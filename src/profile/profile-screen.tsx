import { useFocusEffect, useRouter } from "expo-router";
import Constants from "expo-constants";
import { useCallback, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import { SignOutButton } from "@/auth/sign-out-button";
import { useCurrentAccount } from "@/auth/use-current-account";
import { useNow } from "@/fatigue/use-now";
import { EmptyState } from "@/ui/states/empty-state";
import { LoadError } from "@/ui/states/load-error";
import { loadingLabel } from "@/ui/states/messages";
import { Skeleton } from "@/ui/states/skeleton";
import { viewStateOf } from "@/ui/states/view-state";
import { colors, fontFamily, fontSize, radius, spacing } from "@/theme/tokens";

import { MyIncidentsRow } from "./my-incidents-row";
import { Preferences } from "./preferences";
import { PersonalInfo } from "./personal-info";
import { ProfileHeader } from "./profile-header";
import { useActiveVehicles, useDriverStats } from "./queries";
import { VehicleCard } from "./vehicle-card";

function versionLine(version: string | undefined): string {
  return version ? `TruckConnect Driver · v${version}` : "TruckConnect Driver";
}

const ACCOUNT_SUBJECT = "your profile";
const VEHICLE_SUBJECT = "your vehicle";

export function ProfileScreen(): React.JSX.Element {
  const account = useCurrentAccount();
  const stats = useDriverStats(account.data?.id);
  const vehicles = useActiveVehicles();
  const now = useNow();
  const accountView = viewStateOf(account, () => false);
  const statsView = viewStateOf(stats, () => false);
  const router = useRouter();
  const [isPulling, setIsPulling] = useState(false);

  const refetchAccount = account.refetch;
  const refetchStats = stats.refetch;
  const refetchVehicles = vehicles.refetch;
  const refetchAll = useCallback(
    () =>
      Promise.all([refetchAccount(), refetchStats(), refetchVehicles()]).then(
        () => undefined,
      ),
    [refetchAccount, refetchStats, refetchVehicles],
  );

  // La primera carga ya la hace cada query al montar.
  const isFirstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (isFirstFocus.current) {
        isFirstFocus.current = false;
        return;
      }
      void refetchAll();
    }, [refetchAll]),
  );

  const onRefresh = useCallback(async () => {
    setIsPulling(true);
    try {
      await refetchAll();
    } finally {
      setIsPulling(false);
    }
  }, [refetchAll]);

  return (
    <ScrollView
      testID="profile-scroll"
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={isPulling} onRefresh={onRefresh} />
      }
    >
      <Text accessibilityRole="header" style={styles.title}>
        Profile
      </Text>
      {accountView.status === "ready" ? (
        <>
          <ProfileHeader
            account={accountView.data}
            now={now}
            stats={statsView}
            onRetryStats={() => void refetchStats()}
          />
          <SectionTitle>Personal info</SectionTitle>
          <PersonalInfo account={accountView.data} />
        </>
      ) : null}
      {accountView.status === "error" ? (
        <View style={styles.section}>
          <LoadError
            subject={ACCOUNT_SUBJECT}
            variant="section"
            failure={accountView.failure}
            onRetry={() => void refetchAccount()}
          />
        </View>
      ) : null}
      {accountView.status === "loading" ? (
        <View style={styles.section}>
          <Skeleton
            label={loadingLabel(ACCOUNT_SUBJECT)}
            blocks={[SKELETON_HEIGHT]}
          />
        </View>
      ) : null}
      <SectionTitle>Your vehicle</SectionTitle>
      <VehicleSection
        vehicles={vehicles}
        onRetry={() => void refetchVehicles()}
      />
      <SectionTitle>Preferences</SectionTitle>
      <Preferences />
      <SectionTitle>Reports</SectionTitle>
      <MyIncidentsRow onPress={() => router.push("/incidents")} />
      <View style={styles.footer}>
        <SignOutButton />
        <Text style={styles.version}>
          {versionLine(Constants.expoConfig?.version)}
        </Text>
      </View>
    </ScrollView>
  );
}

function VehicleSection({
  vehicles,
  onRetry,
}: {
  vehicles: ReturnType<typeof useActiveVehicles>;
  onRetry: () => void;
}): React.JSX.Element {
  const view = viewStateOf(vehicles, (items) => items.length === 0);
  switch (view.status) {
    case "error":
      return (
        <View style={styles.section}>
          <LoadError
            subject={VEHICLE_SUBJECT}
            variant="section"
            failure={view.failure}
            onRetry={onRetry}
          />
        </View>
      );
    case "loading":
      return (
        <View style={styles.section}>
          <Skeleton
            label={loadingLabel(VEHICLE_SUBJECT)}
            blocks={[SKELETON_HEIGHT]}
          />
        </View>
      );
    case "empty":
      return (
        <View style={styles.emptyCard}>
          <EmptyState message="No vehicle on file" />
        </View>
      );
    case "ready":
      return (
        <View style={styles.vehicles}>
          {view.data.map((vehicle) => (
            <VehicleCard key={vehicle.id} vehicle={vehicle} />
          ))}
        </View>
      );
  }
}

function SectionTitle({ children }: { children: string }): React.JSX.Element {
  return (
    <Text accessibilityRole="header" style={styles.sectionTitle}>
      {children}
    </Text>
  );
}

const SKELETON_HEIGHT = 112;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xxl },
  title: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  sectionTitle: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.sm,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    textTransform: "uppercase",
    color: colors.textMuted,
  },
  section: { marginHorizontal: spacing.xl },
  vehicles: { gap: spacing.md },
  emptyCard: {
    marginHorizontal: spacing.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  footer: { gap: spacing.lg, padding: spacing.xl },
  version: {
    textAlign: "center",
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
});
