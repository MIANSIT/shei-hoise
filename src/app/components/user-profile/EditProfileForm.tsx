"use client";

import { useState, useEffect } from "react"; // Add useEffect
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Loader2, Save, X } from "lucide-react";
import { ProfileFormData } from "@/lib/types/profile";

// Update the schema to match ProfileFormData
const profileSchema = z.object({
  name: z.string().min(1, "Name is required"),
  phone: z.string(),
  email: z.string().email("Invalid email address"),
  date_of_birth: z.string(),
  gender: z.string(),
  address: z.string(), // Field name is 'address' in customer_profiles
  city: z.string(),
  state: z.string(),
  postal_code: z.string(),
  country: z.string(),
});

// Define the profile type
interface CustomerProfile {
  id: string;
  store_customer_id: string;
  avatar_url: string | null;
  date_of_birth: string | null;
  gender: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  created_at: string;
  updated_at: string;
}

interface EditProfileFormProps {
  user: {
    id: string;
    email: string;
    name: string | null;
    phone: string | null;
    profile?: CustomerProfile | null;
  };
  onCancel: () => void;
  onSave: (data: ProfileFormData) => Promise<void>;
}

export function EditProfileForm({
  user,
  onCancel,
  onSave,
}: EditProfileFormProps) {
  const [isLoading, setIsLoading] = useState(false);
  // const [debugInfo, setDebugInfo] = useState("");

  // Debug the incoming data

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset, // Add reset function
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
  });

  // Initialize form with data when user changes
  useEffect(() => {
    if (user) {
      const defaultValues = {
        name: user.name || "",
        phone: user.phone || "",
        email: user.email || "",
        date_of_birth: user.profile?.date_of_birth || "",
        gender: user.profile?.gender || "",
        address: user.profile?.address || "", // This should show the address
        city: user.profile?.city || "",
        state: user.profile?.state || "",
        postal_code: user.profile?.postal_code || "",
        country: user.profile?.country || "",
      };

      console.log("🔄 EditProfileForm - Setting form defaults:", defaultValues);
      console.log(
        "🔄 EditProfileForm - Address value being set:",
        defaultValues.address
      );

      reset(defaultValues);
    }
  }, [user, reset]);

  const onSubmit = async (data: ProfileFormData) => {
    setIsLoading(true);
    try {
      console.log("📤 EditProfileForm - Submitting data:", data);
      await onSave(data);
    } catch (error) {
      console.error("Error saving profile:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Edit Profile</CardTitle>
        <CardDescription>Update customer personal information</CardDescription>
        {/* Debug info - remove in production */}
        {/* <div className="mt-2 p-2 bg-yellow-50 border border-yellow-200 rounded text-xs">
          <p className="font-semibold">Debug Info:</p>
          <pre className="whitespace-pre-wrap">{debugInfo}</pre>
        </div> */}
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <div className="space-y-4">
            <h3 className="text-lg font-medium">Personal Information</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Full Name *</Label>
                <Input
                  id="name"
                  {...register("name")}
                  placeholder="Enter full name"
                />
                {errors.name && (
                  <div className="text-sm text-red-600">
                    {errors.name.message}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email Address *</Label>
                <Input
                  id="email"
                  type="email"
                  {...register("email")}
                  placeholder="Enter email"
                  disabled
                />
                <div className="text-xs text-gray-500">
                  Email cannot be changed
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="phone">Phone Number</Label>
                <Input
                  id="phone"
                  type="tel"
                  {...register("phone")}
                  placeholder="Enter phone number"
                />
                {errors.phone && (
                  <div className="text-sm text-red-600">
                    {errors.phone.message}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="date_of_birth">Date of Birth</Label>
                <Input
                  id="date_of_birth"
                  type="date"
                  {...register("date_of_birth")}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="gender">Gender</Label>
              <select
                id="gender"
                {...register("gender")}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="">Select gender</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-lg font-medium">Address Information</h3>

            <div className="space-y-2">
              <Label htmlFor="address">Address *</Label>
              <Input
                id="address"
                {...register("address")}
                placeholder="Street address, P.O. box, company name"
                className="border-2 border-blue-300" // Highlight to see if it's rendered
              />
              {errors.address && (
                <div className="text-sm text-red-600">
                  {errors.address.message}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="city">City</Label>
                <Input id="city" {...register("city")} placeholder="City" />
              </div>

              <div className="space-y-2">
                <Label htmlFor="state">State/Province</Label>
                <Input
                  id="state"
                  {...register("state")}
                  placeholder="State or province"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="postal_code">Postal Code</Label>
                <Input
                  id="postal_code"
                  {...register("postal_code")}
                  placeholder="Postal code"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="country">Country</Label>
              <Input
                id="country"
                {...register("country")}
                placeholder="Country"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-4">
            <Button
              type="submit"
              variant="greenish"
              disabled={isLoading}
              className="flex items-center gap-2 "
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {isLoading ? "Saving..." : "Save Changes"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isLoading}
              className="flex items-center gap-2"
            >
              <X className="w-4 h-4" />
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
