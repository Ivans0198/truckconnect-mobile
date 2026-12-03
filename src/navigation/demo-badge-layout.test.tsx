import { Text } from "@/ui/text";
import { renderRouter, screen } from "expo-router/testing-library";

import { useSessionStore } from "@/auth/session-store";

import RootLayout from "../../app/_layout";
import AuthLayout from "../../app/(auth)/_layout";
import NotFound from "../../app/+not-found";
import SignIn from "../../app/(auth)/sign-in";
import TabsLayout from "../../app/(tabs)/_layout";
import HomeLayout from "../../app/(tabs)/(home)/_layout";

jest.mock("@/demo/is-demo", () => ({ isDemo: true }));

jest.mock("@expo-google-fonts/inter", () => ({
  useFonts: () => [true, null],
  Inter_400Regular: 1,
  Inter_500Medium: 1,
  Inter_600SemiBold: 1,
  Inter_700Bold: 1,
  Inter_800ExtraBold: 1,
}));

const Home = () => <Text>Home screen</Text>;
const Other = () => <Text>Other screen</Text>;

const routes = {
  _layout: RootLayout,
  "+not-found": NotFound,
  "(auth)/_layout": AuthLayout,
  "(auth)/sign-in": SignIn,
  "(tabs)/_layout": TabsLayout,
  "(tabs)/(home)/_layout": HomeLayout,
  "(tabs)/(home)/index": Home,
  "(tabs)/fatigue": Other,
  "(tabs)/docs": Other,
  "(tabs)/profile": Other,
  "documents/new": Other,
  "incidents/new": Other,
  "incidents/index": Other,
  "incidents/[id]": Other,
  notifications: Other,
  "orders/[id]/index": Other,
  "orders/[id]/reject": Other,
  "orders/[id]/pod": Other,
};

describe("RootLayout", () => {
  const initialState = useSessionStore.getState();
  beforeEach(() => useSessionStore.setState(initialState, true));

  it("shows the DEMO badge on the login, without a session", async () => {
    useSessionStore.getState().finishRestoring({ hasTokens: false });

    await renderRouter(routes, { initialUrl: "/" });

    expect(await screen.findByText("Welcome back")).toBeOnTheScreen();
    expect(screen.getAllByText("DEMO")).toHaveLength(1);
  });

  it("shows the DEMO badge on the tabs, with a session", async () => {
    useSessionStore.getState().finishRestoring({ hasTokens: true });

    await renderRouter(routes, { initialUrl: "/" });

    expect(await screen.findByText("Home screen")).toBeOnTheScreen();
    expect(screen.getAllByText("DEMO")).toHaveLength(1);
  });
});
