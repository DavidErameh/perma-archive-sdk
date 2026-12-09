// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {ArchivePointer} from "../src/ArchivePointer.sol";

contract Deploy is Script {
    function run() external returns (ArchivePointer ap) {
        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        ap = new ArchivePointer();
        vm.stopBroadcast();
        console2.log("ArchivePointer deployed at:", address(ap));
    }
}
