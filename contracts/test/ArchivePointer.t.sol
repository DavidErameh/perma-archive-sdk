// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ArchivePointer} from "../src/ArchivePointer.sol";

contract ArchivePointerTest is Test {
    ArchivePointer ap;
    address alice = makeAddr("alice");
    bytes32 constant H = keccak256("doc");
    string constant TX = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ"; // exactly 43 chars

    event Anchored(bytes32 indexed contentHash, address indexed submitter, string txId, uint64 timestamp);

    function setUp() public {
        ap = new ArchivePointer();
    }

    function test_TxIdFixtureIs43Chars() public pure {
        assertEq(bytes(TX).length, 43);
    }

    function test_Anchor_StoresAndEmits() public {
        vm.warp(1_700_000_000);
        vm.expectEmit(true, true, false, true);
        emit Anchored(H, alice, TX, 1_700_000_000);
        vm.prank(alice);
        ap.anchor(H, TX);

        ArchivePointer.Pointer memory p = ap.getPointer(H);
        assertEq(p.submitter, alice);
        assertEq(uint256(p.timestamp), 1_700_000_000);
        assertEq(p.txId, TX);
    }

    function test_Anchor_RevertsOnBadLength() public {
        vm.expectRevert(ArchivePointer.InvalidTxId.selector);
        ap.anchor(H, "short");
    }

    function test_Anchor_RevertsOnDuplicate() public {
        ap.anchor(H, TX);
        vm.expectRevert(abi.encodeWithSelector(ArchivePointer.AlreadyAnchored.selector, H));
        ap.anchor(H, TX);
    }

    function test_GetPointer_UnknownIsZeroed() public view {
        ArchivePointer.Pointer memory p = ap.getPointer(keccak256("x"));
        assertEq(p.submitter, address(0));
    }

    function testFuzz_AnyHashAnchorsOnce(bytes32 h) public {
        ap.anchor(h, TX);
        vm.expectRevert(abi.encodeWithSelector(ArchivePointer.AlreadyAnchored.selector, h));
        ap.anchor(h, TX);
    }
}
