import { useSession } from "@/auth/session";
import { Placeholder } from "@/navigation/placeholder";

export default function AccountScreen() {
  const { signOut } = useSession();
  return (
    <Placeholder
      name="Account"
      links={[
        { label: "Switch company", href: "/switch-company" },
        { label: "Notifications", href: "/notifications" },
        { label: "Sign Out", destructive: true, onPress: () => { void signOut(); } },
      ]}
    />
  );
}
