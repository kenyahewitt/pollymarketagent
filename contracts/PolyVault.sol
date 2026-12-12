// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title PolyVault — non-custodial per-user vault
/// @notice Each user can only ever withdraw their own balance. There is NO owner,
///         NO admin, NO fee, NO pause, NO upgrade path. Nobody (including the
///         deployer) can move, freeze or seize a user's funds.
/// @dev UNAUDITED. Get an independent audit before holding meaningful value.
///      Fee-on-transfer / rebasing tokens are credited by the amount actually received.
interface IERC20 {
    function balanceOf(address) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

contract PolyVault {
    /// @dev token address(0) = native coin (ETH / POL)
    mapping(address => mapping(address => uint256)) public balanceOf; // user => token => amount

    event Deposited(address indexed user, address indexed token, uint256 amount);
    event Withdrawn(address indexed user, address indexed token, uint256 amount);

    uint256 private _lock = 1;
    modifier nonReentrant() {
        require(_lock == 1, "REENTRANCY");
        _lock = 2;
        _;
        _lock = 1;
    }

    function depositNative() external payable nonReentrant {
        require(msg.value > 0, "ZERO");
        balanceOf[msg.sender][address(0)] += msg.value;
        emit Deposited(msg.sender, address(0), msg.value);
    }

    function deposit(address token, uint256 amount) external nonReentrant {
        require(token != address(0) && amount > 0, "BAD_ARGS");
        uint256 before = IERC20(token).balanceOf(address(this));
        _safeTransferFrom(token, msg.sender, address(this), amount);
        uint256 received = IERC20(token).balanceOf(address(this)) - before;
        require(received > 0, "NOTHING_RECEIVED");
        balanceOf[msg.sender][token] += received;
        emit Deposited(msg.sender, token, received);
    }

    function withdraw(address token, uint256 amount) public nonReentrant {
        uint256 bal = balanceOf[msg.sender][token];
        require(amount > 0 && amount <= bal, "INSUFFICIENT");
        balanceOf[msg.sender][token] = bal - amount; // effects before interaction
        if (token == address(0)) {
            (bool ok, ) = payable(msg.sender).call{value: amount}("");
            require(ok, "NATIVE_SEND_FAILED");
        } else {
            _safeTransfer(token, msg.sender, amount);
        }
        emit Withdrawn(msg.sender, token, amount);
    }

    function withdrawAll(address token) external {
        withdraw(token, balanceOf[msg.sender][token]);
    }

    receive() external payable {
        revert("USE_depositNative");
    }

    function _safeTransfer(address token, address to, uint256 amount) private {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(IERC20.transfer.selector, to, amount));
        require(ok && (data.length == 0 || abi.decode(data, (bool))), "TRANSFER_FAILED");
    }

    function _safeTransferFrom(address token, address from, address to, uint256 amount) private {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(IERC20.transferFrom.selector, from, to, amount));
        require(ok && (data.length == 0 || abi.decode(data, (bool))), "TRANSFER_FROM_FAILED");
    }
}
