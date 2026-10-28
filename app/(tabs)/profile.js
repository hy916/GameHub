import { Redirect } from "expo-router";

// The app's profile is rendered inside the local shell at /(tabs)/index.
// Keep this legacy route from exposing a second, unauthenticated profile page.
export default function LegacyProfileRoute() {
  return <Redirect href="/" />;
}
