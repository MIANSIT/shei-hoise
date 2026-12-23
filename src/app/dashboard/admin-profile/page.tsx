"use client";

import { useState, useEffect, useRef } from "react";
import { useUserProfile } from "@/lib/hook/profile-user/useAdminProfile";
import { updateUserProfile } from "@/lib/queries/user/updateUserProfile";
import { AccessDenied } from "../../components/user-profile/AccessDenied";
import { ProfileDetailsCard } from "../../components/user-profile/adminProfile/AdminPersonalDetails";
import { EditProfileForm } from "../../components/user-profile/adminProfile/EditAdminProfile";
import { AdminUserWithProfile } from "@/lib/queries/user/getAdminUser";
import { ProfileFormData } from "@/lib/types/adminProfile";
import { useTranslation } from "@/lib/hook/useTranslation";
import { refreshCurrentUser } from "@/lib/hook/useCurrentUser";
import { SheiSkeleton } from "../../components/ui/shei-skeleton";
import { formatDate } from "@/lib/utils/formatDate";
import Link from "next/link";
import { Pencil, Mail, Phone, Store, CalendarDays, ExternalLink } from "lucide-react";

export default function StoreOwnerProfilePage() {
  const { user, loading, error, isAuthenticated } = useUserProfile();
  const t = useTranslation();
  const [isEditing, setIsEditing] = useState(false);
  const [currentUser, setCurrentUser] = useState<AdminUserWithProfile | null>(
    null
  );
  const formRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (user) {
      setCurrentUser(user);
    }
  }, [user]);

  // ✅ STORE OWNER SIDE: Only allow store_owners to edit, block customers and admin
  const showEditButton = Boolean(
    user?.profile && user?.user_type === "store_owner" // Only store_owners can edit on store owner side
  );

  const handleEdit = () => {
    setIsEditing(true);

    // Wait for next render
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 100); // small delay to ensure form is rendered
  };

  const handleCancel = () => {
    setIsEditing(false);
  };

  const handleSave = async (formData: ProfileFormData) => {
    if (!currentUser) return;

    try {
      const { user: updatedUser, profile: updatedProfile } =
        await updateUserProfile(
          currentUser.id,
          {
            first_name: formData.first_name,
            last_name: formData.last_name,
            phone: formData.phone,
          },
          {
            date_of_birth: formData.date_of_birth,
            gender: formData.gender,
            address_line_1: formData.address_line_1,
            address_line_2: formData.address_line_2,
            city: formData.city,
            state: formData.state,
            postal_code: formData.postal_code,
            country: formData.country,
          }
        );

      setCurrentUser({
        ...currentUser,
        ...updatedUser,
        profile: updatedProfile,
      });

      refreshCurrentUser();
      setIsEditing(false);
    } catch (error) {
      console.error("Error updating profile:", error);
      throw error;
    }
  };

  // Additional check: Only store_owners should access this page
  if (user && user.user_type !== "store_owner") {
    return (
      <AccessDenied
        title={t.admin.profileAccessTitle}
        message={t.admin.profileOwnerOnly}
        showHomeButton={true}
        showLoginButton={false}
      />
    );
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <SheiSkeleton className="h-32 w-full rounded-2xl" />
        <div className="grid gap-5 lg:grid-cols-3">
          <SheiSkeleton className="h-64 rounded-2xl lg:col-span-1" />
          <SheiSkeleton className="h-64 rounded-2xl lg:col-span-2" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated || error) {
    return (
      <AccessDenied
        title={error ? t.admin.profileErrTitle : t.admin.profileDeniedTitle}
        message={
          error
            ? t.admin.profileErrDesc
            : t.admin.profileLoginRequired
        }
        showHomeButton={true}
        showLoginButton={!error}
      />
    );
  }

  const displayUser = currentUser || user;
  const fullName =
    [displayUser?.first_name, displayUser?.last_name].filter(Boolean).join(" ") || "—";
  const initials =
    `${displayUser?.first_name?.[0] ?? ""}${displayUser?.last_name?.[0] ?? ""}`.toUpperCase() || "U";
  const notProvided = t.admin.myProfileNotProvided;

  const rows = [
    { icon: Mail, label: t.admin.myProfileEmailAddr, value: displayUser?.email },
    { icon: Phone, label: t.admin.myProfilePhoneNum, value: displayUser?.phone },
    { icon: Store, label: t.admin.myProfileStoreName, value: displayUser?.store_name },
    {
      icon: CalendarDays,
      label: t.admin.myProfileMemberSince,
      value: displayUser?.created_at ? formatDate(displayUser.created_at) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-xl font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            {initials}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold text-foreground">{fullName}</h1>
            <p className="truncate text-sm text-muted-foreground">{displayUser?.email}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                {t.admin.profileRoleOwner}
              </span>
              {displayUser?.store_slug && (
                <Link
                  href={`/${displayUser.store_slug}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  /{displayUser.store_slug}
                  <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>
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
          <h2 className="mb-4 text-sm font-semibold text-foreground">{t.admin.myProfileAccountInfo}</h2>
          <dl className="space-y-4">
            {rows.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="truncate text-sm font-medium text-foreground">{value || notProvided}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>

        <div className="lg:col-span-2" ref={formRef}>
          {isEditing ? (
            <EditProfileForm user={displayUser!} onCancel={handleCancel} onSave={handleSave} />
          ) : (
            <ProfileDetailsCard profile={displayUser?.profile} />
          )}
        </div>
      </div>
    </div>
  );
}
