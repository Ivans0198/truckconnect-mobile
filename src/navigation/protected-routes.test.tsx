import { Text } from "react-native";
import { renderRouter, screen } from "expo-router/testing-library";

import { queryClient } from "@/api/query-client";
import { useSessionStore } from "@/auth/session-store";
import { CURRENT_ACCOUNT_KEY } from "@/auth/use-current-account";
import { orderKey } from "@/orders/queries";
import { driverAccountFixture } from "@/test/auth-fixtures";
import {
  assignedOrder,
  deliveredOrder,
  enRoutePickupOrder,
} from "@/test/order-fixtures";

import RootLayout from "../../app/_layout";
import AuthLayout from "../../app/(auth)/_layout";
import NotFound from "../../app/+not-found";
import SignIn from "../../app/(auth)/sign-in";
import NewDocument from "../../app/documents/new";
import Notifications from "../../app/notifications";
import ActiveOrder from "../../app/(tabs)/(home)/active/[id]";
import OrderDetail from "../../app/orders/[id]/index";
import OrderPod from "../../app/orders/[id]/pod/index";
import OrderPodLayout from "../../app/orders/[id]/pod/_layout";
import OrderReject from "../../app/orders/[id]/reject";
import TabsLayout from "../../app/(tabs)/_layout";
import HomeLayout from "../../app/(tabs)/(home)/_layout";

jest.mock("@expo-google-fonts/inter", () => ({
  useFonts: () => [true, null],
  Inter_400Regular: 1,
  Inter_500Medium: 1,
  Inter_600SemiBold: 1,
  Inter_700Bold: 1,
  Inter_800ExtraBold: 1,
}));

const title = (name: string) =>
  function Screen() {
    return <Text>{`${name} screen`}</Text>;
  };

const routes = {
  _layout: RootLayout,
  "+not-found": NotFound,
  "(auth)/_layout": AuthLayout,
  "(auth)/sign-in": SignIn,
  "(tabs)/_layout": TabsLayout,
  "(tabs)/(home)/_layout": HomeLayout,
  "(tabs)/(home)/index": title("Home"),
  "(tabs)/fatigue": title("Fatigue"),
  "(tabs)/docs": title("Docs"),
  "(tabs)/profile": title("Profile"),
  "(tabs)/(home)/active/[id]": ActiveOrder,
  "orders/[id]/index": OrderDetail,
  "orders/[id]/reject": OrderReject,
  "orders/[id]/pod/_layout": OrderPodLayout,
  "orders/[id]/pod/index": OrderPod,
  "documents/new": NewDocument,
  notifications: Notifications,
};

const signedOut = () =>
  useSessionStore.getState().finishRestoring({ hasTokens: false });
const signedIn = () =>
  useSessionStore.getState().finishRestoring({ hasTokens: true });

describe("protected routes", () => {
  const initialState = useSessionStore.getState();
  beforeEach(() => useSessionStore.setState(initialState, true));

  it.each(["/", "/profile"])(
    "shows the login and no inner screen at %s without a session",
    async (url) => {
      signedOut();

      await renderRouter(routes, { initialUrl: url });

      expect(await screen.findByText("Welcome back")).toBeOnTheScreen();
      expect(screen.queryByText("Home screen")).toBeNull();
      expect(screen.queryByText("Profile screen")).toBeNull();
      expect(screen.queryByRole("tab")).toBeNull();
    },
  );

  it("shows Home with the tab bar at / with a session", async () => {
    signedIn();

    await renderRouter(routes, { initialUrl: "/" });

    expect(await screen.findByText("Home screen")).toBeOnTheScreen();
    expect(screen.getAllByRole("tab")).toHaveLength(4);
  });

  it.each([["/orders/o1/reject", "Reject order"]])(
    "shows %s with a session",
    async (url, heading) => {
      signedIn();

      await renderRouter(routes, { initialUrl: url });

      expect(await screen.findByText(heading)).toBeOnTheScreen();
    },
  );

  it("shows the proof of delivery entry with a session", async () => {
    signedIn();
    queryClient.setQueryData(orderKey("o1"), deliveredOrder);
    queryClient.setQueryData(CURRENT_ACCOUNT_KEY, driverAccountFixture);

    await renderRouter(routes, { initialUrl: "/orders/o1/pod" });

    expect(await screen.findByText("Proof of delivery")).toBeOnTheScreen();
    queryClient.clear();
  });

  // renderRouter deja los timers de jest falsos y la respuesta de msw nunca
  // llega: el detalle se prueba con su orden ya en la caché.
  it("shows the order detail with a session", async () => {
    signedIn();
    queryClient.setQueryData(orderKey("o1"), assignedOrder);

    await renderRouter(routes, { initialUrl: "/orders/o1" });

    expect(await screen.findByText("Assigned order")).toBeOnTheScreen();
    queryClient.clear();
  });

  it("shows the active order with a session", async () => {
    signedIn();
    queryClient.setQueryData(orderKey("o1"), enRoutePickupOrder);

    await renderRouter(routes, { initialUrl: "/active/o1" });

    expect(await screen.findByText("Active order")).toBeOnTheScreen();
    queryClient.clear();
  });

  it.each(["/active/o1", "/orders/o1", "/orders/o1/reject", "/orders/o1/pod"])(
    "shows the login and no order screen at %s without a session",
    async (url) => {
      signedOut();

      await renderRouter(routes, { initialUrl: url });

      expect(await screen.findByText("Welcome back")).toBeOnTheScreen();
      expect(
        screen.queryByRole("header", { name: /order|delivery/i }),
      ).toBeNull();
    },
  );

  it("does not reach /sign-in with a session", async () => {
    signedIn();

    await renderRouter(routes, { initialUrl: "/sign-in" });

    expect(await screen.findByText("Home screen")).toBeOnTheScreen();
    expect(screen.queryByText("Welcome back")).toBeNull();
  });

  it.each([
    ["/documents/new", "Upload document"],
    ["/notifications", "Notifications"],
  ])("shows the screen at %s with a session", async (url, heading) => {
    signedIn();

    await renderRouter(routes, { initialUrl: url });

    expect(
      await screen.findByRole("header", { name: heading }),
    ).toBeOnTheScreen();
  });

  it.each(["/documents/new", "/notifications"])(
    "shows the login and not the screen at %s without a session",
    async (url) => {
      signedOut();

      await renderRouter(routes, { initialUrl: url });

      expect(await screen.findByText("Welcome back")).toBeOnTheScreen();
      expect(
        screen.queryByRole("header", { name: "Upload document" }),
      ).toBeNull();
      expect(
        screen.queryByRole("header", { name: "Notifications" }),
      ).toBeNull();
    },
  );
});
