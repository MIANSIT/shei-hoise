"use client";

import { useState, useEffect } from "react";
import { useUserProfile } from "../../../lib/hook/profile-user/useUserProfile";
import { updateCustomerProfile } from "@/lib/queries/user/updateCustomerProfile";
import { AccessDenied } from "../../components/user-profile/AccessDenied";
import { ProfileDetailsCard } from "../../components/user-profile/ProfileDetailsCard";
import { EditProfileForm } from "../../components/user-profile/EditProfileForm";
import { UserWithProfile } from "@/lib/queries/user/getUserProfile";
import { AdminUserWithProfile } from "@/lib/queries/user/getAdminUser";
import { ProfileFormData } from "@/lib/types/profile";
import { useTranslation } from "@/lib/hook/useTranslation";
import { SheiSkeleton } from "../../components/ui/shei-skeleton";
import { formatDate } from "@/lib/utils/formatDate";
import { Pencil, Mail, Phone, Store, CalendarDays } from "lucide-react";

/** In-page placeholder: the store header and footer stay on screen while the profile loads. */
function ProfileSkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6">
      <SheiSkeleton className="h-32 w-full rounded-2xl" />
      <div className="grid gap-5 lg:grid-cols-3">
        <SheiSkeleton className="h-64 rounded-2xl lg:col-span-1" />
        <SheiSkeleton className="h-64 rounded-2xl lg:col-span-2" />
      </div>
    </div>
  );
}

type DisplayUser = UserWithProfile | AdminUserWithProfile;

// ✅ Type guard for Admin/Store Owner
function isAdminUser(user: DisplayUser): user is AdminUserWithProfile {
  return "first_name" in user;
}

// ✅ Type guard for Customer
function isCustomerUser(user: DisplayUser): user is UserWithProfile {
  return user.user_type === "customer";
}

export default function UserProfilePage() {
  const t = useTranslation();
  const { user, loading, error, isAuthenticated, isCustomer } =
    useUserProfile();
  const [currentUser, setCurrentUser] = useState<DisplayUser | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    if (user) {
      setCurrentUser(user);
    }
  }, [user]);

  const handleEdit = () => setIsEditing(true);
  const handleCancel = () => setIsEditing(false);

  const handleSave = async (formData: ProfileFormData) => {
    if (!currentUser || !isCustomerUser(currentUser)) {
      return;
    }

    try {
      // Update store customer profile
      const { data: userUpdate, profile: profileUpdate } =
        await updateCustomerProfile(
          currentUser.id,
          {
            name: formData.name,
            phone: formData.phone,
            email: formData.email,
          },
          {
            date_of_birth: formData.date_of_birth,
            gender: formData.gender,
            address: formData.address,
            city: formData.city,
            state: formData.state,
            postal_code: formData.postal_code,
            country: formData.country,
          }
        );

      // Update the local state
      const updatedUser: UserWithProfile = {
        ...currentUser,
        name: formData.name,
        phone: formData.phone,
        email: formData.email,
        profile: profileUpdate
          ? {
              ...currentUser.profile,
              ...profileUpdate,
            }
          : currentUser.profile,
      };

      setCurrentUser(updatedUser);
      setIsEditing(false);
    } catch (err) {
      console.error("Error updating profile:", err);
      throw err;
    }
  };

  if (loading) return <ProfileSkeleton />;

  if (!isAuthenticated || error) {
    return (
      <AccessDenied
        title={error ? t.admin.accessDeniedErrorTitle : t.admin.accessDeniedTitle}
        message={
          error
            ? t.admin.accessDeniedFailedLoad
            : t.admin.accessDeniedPleaseLogin
        }
        showHomeButton={true}
        showLoginButton={!error}
      />
    );
  }

  const displayUser = currentUser || user;
  if (!displayUser) {
    return <ProfileSkeleton />;
  }

  // Safely get names using type guard
  const firstName = isAdminUser(displayUser)
    ? displayUser.first_name
    : displayUser.name?.split(" ")[0] || displayUser.name;
  const lastName = isAdminUser(displayUser)
    ? displayUser.last_name
    : displayUser.name?.split(" ").slice(1).join(" ") || "";

  // const fullName = isAdminUser(displayUser)
  //   ? `${displayUser.first_name || ""} ${displayUser.last_name || ""}`.trim()
  //   : displayUser.name || "";

  // Prepare profile data for EditProfileForm
  const getProfileData = () => {
    if (isCustomerUser(displayUser)) {
      return {
        id: displayUser.id,
        email: displayUser.email,
        name: displayUser.name,
        phone: displayUser.phone,
        profile: displayUser.profile,
      };
    }
    // For admin users (though they shouldn't edit from here)
    return {
      id: displayUser.id,
      email: displayUser.email,
      name: `${displayUser.first_name || ""} ${
        displayUser.last_name || ""
      }`.trim(),
      phone: displayUser.phone,
      profile: displayUser.profile,
    };
  };

  // Only show edit button for customers
  const showEditButton = isCustomerUser(displayUser);

  const fullName = [firstName, lastName].filter(Boolean).join(" ") || "—";
  const initials = `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase() || "U";
  const notProvided = t.admin.myProfileNotProvided;
  const rows = [
    { icon: Mail, label: t.admin.myProfileEmailAddr, value: displayUser.email },
    { icon: Phone, label: t.admin.myProfilePhoneNum, value: displayUser.phone },
    { icon: Store, label: t.admin.myProfileStoreName, value: displayUser.store_name },
    {
      icon: CalendarDays,
      label: t.admin.myProfileMemberSince,
      value: displayUser.created_at ? formatDate(displayUser.created_at) : null,
    },
  ];

  // The store's own header and footer come from the store layout, and its brand colours reach
  // every token used here (primary, card, background), so this page follows the store's palette.
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-xl font-bold text-primary">
            {initials}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold text-card-foreground">{fullName}</h1>
            <p className="truncate text-sm text-muted-foreground">{displayUser.email}</p>
            <span className="mt-2 inline-block rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
              {displayUser.is_active ? t.admin.myProfileActive : t.admin.myProfileInactive}
            </span>
          </div>
        </div>
        {showEditButton && !isEditing && (
          <button
            type="button"
            onClick={handleEdit}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Pencil className="h-4 w-4" />
            {t.admin.myProfileEditBtn}
          </button>
        )}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-1">
          <h2 className="mb-4 text-sm font-semibold text-card-foreground">{t.admin.myProfileAccountInfo}</h2>
          <dl className="space-y-4">
            {rows.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                  <Icon className="h-4 w-4 text-primary" />
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="truncate text-sm font-medium text-card-foreground">{value || notProvided}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>

        <div className="lg:col-span-2">
          {isEditing && showEditButton ? (
            <EditProfileForm user={getProfileData()} onCancel={handleCancel} onSave={handleSave} />
          ) : (
            <ProfileDetailsCard profile={displayUser.profile} />
          )}
        </div>
      </div>
    </div>
  );
}
