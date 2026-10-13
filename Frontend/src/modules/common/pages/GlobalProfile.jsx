import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertTriangle, ArrowLeft, Car, ChevronRight, ClipboardList, FileText, Gift, HardHat, Heart,
  HelpCircle, Info, Package, Power, ReceiptText, Scale, ShieldCheck, ShoppingBasket, Ticket,
  User, Wallet, Wrench, UtensilsCrossed, Briefcase, Truck,
} from "lucide-react";
import AnimatedPage from "@food/components/user/AnimatedPage";
import { Card, CardContent } from "@food/components/ui/card";
import { Button } from "@food/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@food/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@food/components/ui/dialog";
import { ProfileProvider, useProfile } from "@food/context/ProfileContext";
import { authAPI, userAPI } from "@food/api";
import DeliveryPartnerRequest from "@/modules/common/components/DeliveryPartnerRequest";
import ModuleBottomNav from "@/modules/common/components/ModuleBottomNav";
import { firebaseAuth } from "@food/firebase";
import { clearModuleAuth } from "@food/utils/auth";
import { clearAuthState } from "@/app/slices/authSlice";
import { useEnabledModules } from "@/modules/common/hooks/useEnabledModules";

/**
 * The one customer profile, opened from the service picker (/modules).
 *
 * It looks and reads like the Food profile on purpose and reads the same customer
 * record (the same ProfileProvider Food uses), so a name or photo changed in either
 * place shows in both. What differs is the list: instead of one service's links it
 * carries every service's activity, plus help and legal. Food keeps its own profile
 * at /food/user/profile.
 *
 * A service's block only appears while that module is switched on.
 */

const USER_SESSION_PREFERENCE_KEYS = ["userVegMode", "food-under-250-filters"];

const ACCOUNT_LINKS = [
  { label: "Your profile", icon: User, to: "/profile/edit" },
  { label: "Wallet", icon: Wallet, to: "/food/user/wallet" },
  { label: "Coupons & offers", icon: Ticket, to: "/profile/coupons" },
  { label: "Favourites", icon: Heart, to: "/profile/favorites" },
  { label: "Refer & earn", icon: Gift, to: "/food/user/profile/refer-earn" },
];

/** What the customer has done in each service. `moduleKey` ties a group to its on/off switch. */
const ACTIVITY_GROUPS = [
  {
    moduleKey: "food",
    title: "Food",
    links: [
      { label: "Food orders", icon: UtensilsCrossed, to: "/food/user/orders" },
      { label: "Table bookings", icon: ClipboardList, to: "/food/user/bookings" },
    ],
  },
  {
    moduleKey: "quickCommerce",
    title: "Groceries",
    links: [
      { label: "Grocery orders", icon: ShoppingBasket, to: "/quick/orders" },
      { label: "Grocery transactions", icon: ReceiptText, to: "/quick/transactions" },
    ],
  },
  { moduleKey: "taxi", title: "Taxi", links: [{ label: "My rides", icon: Car, to: "/taxi/rides" }] },
  { moduleKey: "porter", title: "Porter", links: [{ label: "My shipments", icon: Package, to: "/porter/shipments" }] },
  {
    moduleKey: "serviceProvider",
    title: "Home Services",
    links: [{ label: "My bookings", icon: Wrench, to: "/services/my-bookings" }],
  },
  {
    moduleKey: "construction",
    title: "Construction",
    links: [
      { label: "Site visits", icon: ClipboardList, to: "/construction/site-visits" },
      { label: "Quotations", icon: FileText, to: "/construction/quotations" },
      { label: "Projects", icon: HardHat, to: "/construction/projects" },
    ],
  },
  {
    moduleKey: "amc",
    title: "AMC",
    links: [
      { label: "My AMC plans", icon: Briefcase, to: "/amc/visits" },
      { label: "AMC quotations", icon: FileText, to: "/amc/quotes" },
      { label: "AMC projects", icon: HardHat, to: "/amc/projects" },
    ],
  },
  { moduleKey: "security", title: "QR Security", links: [{ label: "My tags & alerts", icon: ShieldCheck, to: "/security" }] },
];

const HELP_LINKS = [
  { label: "Help & support", icon: HelpCircle, to: "/profile/support" },
  { label: "Report a safety emergency", icon: AlertTriangle, to: "/food/user/profile/report-safety-emergency" },
  { label: "About us", icon: Info, to: "/profile/about" },
];

const LEGAL_LINKS = [
  { label: "Terms & conditions", icon: Scale, to: "/profile/terms" },
  { label: "Privacy policy", icon: Scale, to: "/profile/privacy" },
  { label: "Refund policy", icon: Scale, to: "/profile/refund" },
  { label: "Cancellation policy", icon: Scale, to: "/profile/cancellation" },
  { label: "Shipping policy", icon: Scale, to: "/profile/shipping" },
];

/** One row, drawn exactly as the Food profile draws its options. */
function OptionRow({ icon: Icon, label, to, onClick, busy, danger }) {
  const body = (
    <motion.div whileHover={{ x: 4, scale: 1.01 }} transition={{ duration: 0.2, type: "spring", stiffness: 300 }}>
      <Card
        className="bg-white dark:bg-[#1a1a1a] py-0 rounded-xl shadow-sm border-0 dark:border-gray-800 cursor-pointer"
        onClick={onClick}
      >
        <CardContent className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <motion.div
              className={`${danger ? "bg-rose-50 dark:bg-rose-950/30" : "bg-gray-100 dark:bg-gray-800"} rounded-full p-2`}
              whileHover={{ rotate: 15, scale: 1.1 }}
              transition={{ duration: 0.3 }}
            >
              <Icon
                className={`h-5 w-5 ${danger ? "text-rose-600 dark:text-rose-400" : "text-gray-700 dark:text-gray-300"} ${busy ? "animate-pulse" : ""}`}
              />
            </motion.div>
            <span className={`text-base font-medium ${danger ? "text-rose-600 dark:text-rose-400" : "text-gray-900 dark:text-white"}`}>
              {label}
            </span>
          </div>
          <motion.div whileHover={{ x: 4 }} transition={{ duration: 0.2 }}>
            <ChevronRight className="h-5 w-5 text-gray-400 dark:text-gray-500" />
          </motion.div>
        </CardContent>
      </Card>
    </motion.div>
  );
  return to ? <Link to={to} className="block">{body}</Link> : body;
}

function Group({ title, children }) {
  return (
    <div className="mb-3">
      {title ? (
        <p className="mb-2 mt-4 px-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {title}
        </p>
      ) : null}
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function GlobalProfileContent() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { userProfile } = useProfile();
  const { modules } = useEnabledModules();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deliveryRef = useRef(null);

  const groups = useMemo(
    () => ACTIVITY_GROUPS.filter((group) => modules?.[group.moduleKey] !== false),
    [modules],
  );

  const avatarInitial =
    userProfile?.name?.charAt(0)?.toUpperCase() || userProfile?.phone?.charAt(1)?.toUpperCase() || "U";
  const displayName = userProfile?.name || userProfile?.phone || "User";
  const hasValidEmail = Boolean(userProfile?.email && userProfile.email.trim() !== "" && userProfile.email.includes("@"));
  const avatarSrc =
    typeof userProfile?.profileImage === "string"
      ? userProfile.profileImage.trim() || undefined
      : userProfile?.profileImage?.url || undefined;

  /** Everything a finished session leaves behind, shared by logging out and deleting the account. */
  const clearLocalSession = () => {
    clearModuleAuth("user");
    ["accessToken", "user_authenticated", "user_user", "user", "cart", ...USER_SESSION_PREFERENCE_KEYS].forEach((key) =>
      localStorage.removeItem(key),
    );
    try {
      sessionStorage.removeItem("user_post_login_redirect_v1");
    } catch {
      /* ignore */
    }
    dispatch(clearAuthState());
    window.dispatchEvent(new Event("userAuthChanged"));
  };

  const handleDeleteAccount = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await userAPI.deleteAccount();
      clearLocalSession();
      toast.success("Account deleted successfully");
      navigate("/user/auth/login", { replace: true });
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to delete account. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      // Best effort: the server session and a Google sign-in. Local cleanup runs regardless.
      try {
        await authAPI.logout(null, null, "web");
      } catch {
        /* continue with local cleanup */
      }
      try {
        const { signOut } = await import("firebase/auth");
        if (firebaseAuth?.currentUser) await signOut(firebaseAuth);
      } catch {
        /* continue with local cleanup */
      }
    } finally {
      clearLocalSession();
      toast.success("Logged out successfully");
      setLoggingOut(false);
      navigate("/user/auth/login", { replace: true });
    }
  };

  return (
    <AnimatedPage className="min-h-screen bg-[#f5f5f5] dark:bg-[#0a0a0a]">
      <div className="max-w-md md:max-w-2xl lg:max-w-4xl xl:max-w-5xl mx-auto px-4 sm:px-6 md:px-8 lg:px-10 xl:px-12 py-4 sm:py-6 md:py-8 lg:py-10 pb-32 sm:pb-32">
        {/* Header: Back Arrow */}
        <div className="flex items-center mb-4">
          <Link to="/modules">
            <Button variant="ghost" size="icon" className="h-8 w-8 p-0">
              <ArrowLeft className="h-5 w-5 text-black dark:text-white" />
            </Button>
          </Link>
        </div>

        {/* Profile Info Card */}
        <Card className="bg-white dark:bg-[#1a1a1a] rounded-2xl py-0 pt-1 shadow-sm mb-0 border-0 dark:border-gray-800 overflow-hidden">
          <CardContent className="p-4 py-0 pt-2">
            <div className="flex items-start gap-4 mb-4">
              <motion.div whileHover={{ scale: 1.1, rotate: 5 }} transition={{ duration: 0.3, type: "spring", stiffness: 300 }}>
                <Avatar className="h-16 w-16 bg-primary-orange/10 border-0">
                  {avatarSrc && <AvatarImage src={avatarSrc} alt={displayName} />}
                  <AvatarFallback className="bg-primary-orange/10 text-primary-orange text-2xl font-semibold">
                    {avatarInitial}
                  </AvatarFallback>
                </Avatar>
              </motion.div>
              <div className="flex-1 pt-1">
                <h2 className="text-xl font-bold text-black dark:text-white mb-1">{displayName}</h2>
                {hasValidEmail && <p className="text-sm text-black dark:text-gray-300 mb-1">{userProfile.email}</p>}
                {userProfile?.phone && (
                  <p className={`text-sm ${hasValidEmail ? "text-gray-600 dark:text-gray-400" : "text-black dark:text-white"} mb-3`}>
                    {userProfile.phone}
                  </p>
                )}
                {!hasValidEmail && !userProfile?.phone && (
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">Not available</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Group>
          {ACCOUNT_LINKS.map((item) => <OptionRow key={item.label} {...item} />)}
        </Group>

        {groups.map((group) => (
          <Group key={group.moduleKey} title={group.title}>
            {group.links.map((item) => <OptionRow key={item.label} {...item} />)}
          </Group>
        ))}

        <Group title="Help & safety">
          {HELP_LINKS.map((item) => <OptionRow key={item.label} {...item} />)}
        </Group>

        <Group title="Legal">
          {LEGAL_LINKS.map((item) => <OptionRow key={item.label} {...item} />)}
        </Group>

        <Group title="Partner with us">
          <OptionRow icon={Truck} label="Become as a Delivery Boy" onClick={() => deliveryRef.current?.start()} />
        </Group>

        <Group>
          <OptionRow
            icon={Power}
            label={loggingOut ? "Logging out..." : "Log out"}
            busy={loggingOut}
            onClick={() => !loggingOut && setLogoutOpen(true)}
          />
          {userProfile?.role !== "ADMIN" && (
            <OptionRow
              icon={AlertTriangle}
              danger
              busy={deleting}
              label={deleting ? "Deleting account..." : "Delete Account"}
              onClick={() => !deleting && setDeleteOpen(true)}
            />
          )}
        </Group>
      </div>

      <DeliveryPartnerRequest ref={deliveryRef} userProfile={userProfile} />
      <ModuleBottomNav active="account" />

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Account?</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete your account? This action is irreversible. All your profile settings,
              transactions, and balance will be disabled.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" className="flex-1" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              No, Keep it
            </Button>
            <Button
              className="flex-1 bg-rose-600 font-bold text-white hover:bg-rose-700"
              onClick={() => {
                setDeleteOpen(false);
                handleDeleteAccount();
              }}
              disabled={deleting}
            >
              Yes, Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Log out?</DialogTitle>
            <DialogDescription>You will need to sign in again to use any of the services.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" className="flex-1" onClick={() => setLogoutOpen(false)} disabled={loggingOut}>
              Cancel
            </Button>
            <Button
              className="flex-1 bg-red-600 text-white hover:bg-red-700"
              onClick={() => {
                setLogoutOpen(false);
                handleLogout();
              }}
              disabled={loggingOut}
            >
              Log out
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AnimatedPage>
  );
}

/** The provider is the same one Food wraps its screens in, so both profiles read one customer record. */
export default function GlobalProfile() {
  return (
    <ProfileProvider>
      <GlobalProfileContent />
    </ProfileProvider>
  );
}
