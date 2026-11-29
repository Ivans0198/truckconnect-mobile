import { onlineManager } from "@tanstack/react-query";

import { setNetwork } from "@/test/native-doubles";

import { connectNetworkState } from "./network";

describe("connectNetworkState", () => {
  afterEach(() => onlineManager.setOnline(true));

  it("marks TanStack offline when the network drops", () => {
    const disconnect = connectNetworkState();
    setNetwork({ isConnected: false, isInternetReachable: false });
    expect(onlineManager.isOnline()).toBe(false);
    disconnect();
  });

  it("marks TanStack online when the network returns", () => {
    const disconnect = connectNetworkState();
    setNetwork({ isConnected: false, isInternetReachable: false });
    setNetwork({ isConnected: true, isInternetReachable: true });
    expect(onlineManager.isOnline()).toBe(true);
    disconnect();
  });

  it("is offline when connected without internet reachability", () => {
    const disconnect = connectNetworkState();
    setNetwork({ isConnected: true, isInternetReachable: false });
    expect(onlineManager.isOnline()).toBe(false);
    disconnect();
  });

  it("stops listening once disconnected", () => {
    connectNetworkState()();
    setNetwork({ isConnected: false, isInternetReachable: false });
    expect(onlineManager.isOnline()).toBe(true);
  });
});
