/* eslint-disable @typescript-eslint/no-explicit-any */
// app/[store_slug]/login/LoginForm.tsx - PRODUCTION READY PHONE-FIRST
"use client";
import { storeBase, storeHome } from "@/lib/utils/storePath";

import { useState, useEffect } from "react";
import { signUpCustomer } from "@/lib/queries/customerAuth/signUpCustomer";
import { useRouter, useSearchParams, useParams } from "next/navigation";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { useCheckoutStore } from "@/lib/store/userInformationStore";
import { refreshCustomerData } from "@/lib/hook/useCurrentCustomer";
import { supabase } from "@/lib/supabase";
import { getCustomerByPhone } from "@/lib/queries/customers/getCustomerByPhone";
import { getCustomerByEmail, updateCustomerEmailByPhone } from "@/lib/queries/customers/getCustomerByEmail";
import { linkAuthToCustomer } from "@/lib/queries/customers/getCustomerByEmail";
import { 
  EmailOrPhoneStep, 
  PasswordStep, 
  EmailInputStep,
  LoadingStep 
} from "../../components/auth/Customer/LoginSteps";
import { useTranslation } from "@/lib/hook/useTranslation";

type LoginStep = "emailOrPhone" | "emailInput" | "password" | "loading";

interface CustomerData {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  auth_user_id: string | null;
  profile_id: string | null;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const params = useParams();
  
  const storeSlug = params.store_slug as string;
  const redirectParam = searchParams.get("redirect");
  const phoneFromParams = searchParams.get("phone");
  const emailFromParams = searchParams.get("email");
  
  const getRedirectUrl = () => {
    if (redirectParam) return redirectParam;
    return `${storeHome(storeSlug)}`;
  };
  
  const redirectTo = getRedirectUrl();
  const { success, error, info } = useSheiNotification();
  const { formData, clearAccountCreationFlags } = useCheckoutStore();
  const t = useTranslation();
  
  const [step, setStep] = useState<LoginStep>("emailOrPhone");
  const [inputValue, setInputValue] = useState("");
  const [inputType, setInputType] = useState<"email" | "phone">("phone"); // Default to phone
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [customerData, setCustomerData] = useState<CustomerData | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");

  // Store current page as previous page
  useEffect(() => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem("preLoginPage", window.location.pathname);
    }
  }, []);

  // Pre-fill from params or Zustand
  useEffect(() => {
    const timer = setTimeout(() => {
      if (phoneFromParams) {
        const cleanedPhone = phoneFromParams.replace(/\D/g, '');
        setInputValue(phoneFromParams);
        setPhoneNumber(cleanedPhone);
        setInputType("phone");
      } else if (emailFromParams) {
        setInputValue(emailFromParams);
        setInputType("email");
      } else if (formData.phone) {
        const cleanedPhone = formData.phone.replace(/\D/g, '');
        setInputValue(formData.phone);
        setPhoneNumber(cleanedPhone);
        setInputType("phone");
      } else if (formData.email) {
        setInputValue(formData.email);
        setInputType("email");
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [formData, phoneFromParams, emailFromParams]);

  // Function to detect if input is phone or email
  const detectInputType = (value: string): "email" | "phone" => {
    const phoneRegex = /^[0-9]+$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    
    // Remove spaces and special characters for phone check
    const cleanedValue = value.replace(/\D/g, '');
    
    if (phoneRegex.test(cleanedValue) && cleanedValue.length >= 10) {
      return "phone";
    } else if (emailRegex.test(value)) {
      return "email";
    }
    
    // Default to phone for Bangladesh
    return "phone";
  };

  // Clean phone number
  const cleanPhoneNumber = (phone: string): string => {
    return phone.replace(/\D/g, '').slice(0, 11);
  };

  // Handle email/phone submission
  const handleInputSubmit = async () => {
    if (!inputValue.trim()) {
      error(t.auth.enterPhoneOrEmailError);
      return;
    }

    setIsProcessing(true);
    setStep("loading");

    try {
      const detectedType = detectInputType(inputValue);
      
      if (detectedType === "phone") {
        // Handle phone number
        const cleanedPhone = cleanPhoneNumber(inputValue);
        setPhoneNumber(cleanedPhone);
        
        if (cleanedPhone.length !== 11) {
          error(t.auth.invalidPhoneError);
          setStep("emailOrPhone");
          setIsProcessing(false);
          return;
        }

        // Check if phone exists in database
        const customerByPhone = await getCustomerByPhone(cleanedPhone, storeSlug);
        
        if (customerByPhone) {
          // Phone found in database
          setCustomerData(customerByPhone);
          
          if (customerByPhone.email && customerByPhone.email.trim() !== "") {
            // Phone has email associated
            setEmail(customerByPhone.email);
            
            if (customerByPhone.auth_user_id) {
              // Account exists and has auth, go to password
              success(t.auth.accountFoundEnterPassword);
              setStep("password");
            } else {
              // Phone+email but no auth account
              info(t.auth.accountNeedsSetup);
              setStep("password");
            }
          } else {
            // Phone found but no email - need to ask for email
            info(t.auth.enterEmailForAccount);
            setStep("emailInput");
          }
        } else {
          // Phone not found - treat as new user
          info(t.auth.noAccountWithPhone);
          setTimeout(() => {
            router.push(`${storeBase(storeSlug)}/signup?phone=${encodeURIComponent(cleanedPhone)}`);
          }, 1000);
        }
      } else {
        // Handle email
        const customerByEmail = await getCustomerByEmail(inputValue, storeSlug);
        
        if (customerByEmail) {
          setCustomerData(customerByEmail);
          setEmail(customerByEmail.email);
          
          if (customerByEmail.auth_user_id) {
            success(t.auth.accountFoundEnterPassword);
            setStep("password");
          } else {
            info(t.auth.accountFoundNeedsSetup);
            setStep("password");
          }
        } else {
          info(t.auth.noAccountWithEmail);
          setTimeout(() => {
            router.push(`${storeBase(storeSlug)}/signup?email=${encodeURIComponent(inputValue)}`);
          }, 1000);
        }
      }
    } catch (err: any) {
      console.error("Error checking input:", err);
      error(t.auth.failedCheckAccount);
      setStep("emailOrPhone");
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle email input (for phone without email)
  const handleEmailSubmit = async () => {
    if (!email.trim() || !email.includes("@")) {
      error(t.auth.invalidEmailError);
      return;
    }

    setIsProcessing(true);
    setStep("loading");

    try {
      // Check if email already exists in another account
      const existingCustomer = await getCustomerByEmail(email, storeSlug);
      
      if (existingCustomer) {
        // Email exists - check if it's the same customer
        if (customerData && existingCustomer.id === customerData.id) {
          // Same customer, just update email
          await updateCustomerEmailByPhone(phoneNumber, email);
          setCustomerData({ ...customerData, email });
          
          if (existingCustomer.auth_user_id) {
            success(t.auth.emailUpdatedEnterPassword);
            setStep("password");
          } else {
            setStep("password");
          }
        } else {
          // Email belongs to different customer - ask what to do
          error(t.auth.emailAlreadyRegisteredOther);
          setStep("emailInput");
        }
      } else {
        // New email - update the phone record with this email
        if (customerData) {
          const updated = await updateCustomerEmailByPhone(phoneNumber, email);
          if (updated) {
            setCustomerData({ ...customerData, email });
            success(t.auth.emailAddedToAccount);
            setStep("password");
          } else {
            throw new Error("Failed to update email");
          }
        }
      }
    } catch (err: any) {
      console.error("Error processing email:", err);
      error(err.message || t.auth.failedProcessEmail);
      setStep("emailInput");
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle login/password submission
  const handleLogin = async () => {
    if (!password) {
      error(t.auth.enterPasswordError);
      return;
    }

    setIsProcessing(true);

    try {
      const customerId = customerData?.id;

      // Check if auth account already exists
      if (customerData?.auth_user_id) {
        // Account exists - login
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.toLowerCase(),
          password: password,
        });

        if (authError) {
          if (authError.message.includes("Invalid login credentials")) {
            throw new Error(t.auth.invalidPasswordError);
          } else if (authError.message.includes("Email not confirmed")) {
            throw new Error(t.auth.verifyEmailError);
          } else {
            throw authError;
          }
        }

        success(t.auth.loginSuccess, { duration: 1000 });
        
      } else {
        // No auth account - sign up
        // Created already confirmed — customers get no confirmation email.
        const { data: authData, error: authError } = await signUpCustomer(
          email,
          password,
          { phone: phoneNumber || customerData?.phone },
        );

        if (authError) {
          if (authError.message.includes("already registered")) {
            // Try to login instead
            const { error: loginError } = await supabase.auth.signInWithPassword({
              email: email.toLowerCase(),
              password: password,
            });
            
            if (loginError) throw loginError;
          } else {
            throw authError;
          }
        }

        if (authData.user) {
          const isAlreadyRegistered =
            authData.user.identities && authData.user.identities.length === 0;

          if (isAlreadyRegistered) {
            // Supabase returned an obfuscated "fake success" response (email
            // confirmations are on and this email already has a real, confirmed
            // account). authData.user.id is NOT a real auth.users row here —
            // sign in for real to get the actual id before linking.
            const { data: realSignIn, error: realSignInError } =
              await supabase.auth.signInWithPassword({
                email: email.toLowerCase(),
                password: password,
              });

            if (realSignInError) {
              throw new Error(t.auth.invalidPasswordError);
            }

            if (customerId && realSignIn.user) {
              await linkAuthToCustomer(customerId, realSignIn.user.id);
            }

            success(t.auth.accountLinked, { duration: 1000 });
          } else {
            if (customerId) {
              await linkAuthToCustomer(customerId, authData.user.id);
            }
            success(t.auth.accountCreatedLoggedIn, { duration: 1000 });
          }
        }
      }

      refreshCustomerData();
      clearAccountCreationFlags();

      // Redirect
      setTimeout(() => {
        let finalRedirectUrl = redirectTo;
        if (typeof window !== "undefined") {
          const preLoginPage = sessionStorage.getItem("preLoginPage");
          if (preLoginPage && !preLoginPage.includes("/login")) {
            finalRedirectUrl = preLoginPage;
          }
        }
        router.push(finalRedirectUrl);
      }, 800);

    } catch (err: any) {
      console.error("Login error:", err);
      error(err.message || t.auth.loginFailed);
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle signup redirect
  const handleSignup = () => {
    const queryParams = new URLSearchParams();
    if (inputType === "phone" && phoneNumber) {
      queryParams.set("phone", phoneNumber);
    } else if (inputType === "email" && inputValue) {
      queryParams.set("email", inputValue);
    }
    
    // Keep the page they came from, so a new customer is also sent back after signing up.
    if (redirectParam) queryParams.set("redirect", redirectParam);

    router.push(`${storeBase(storeSlug)}/signup?${queryParams.toString()}`);
  };

  // Reset to initial step
  const resetToInitial = () => {
    setStep("emailOrPhone");
    setPassword("");
    setCustomerData(null);
  };

  // Back to email input step
  const backToEmailInput = () => {
    setStep("emailInput");
  };

  return (
    <div className="max-w-md mx-auto w-full">
      {step === "emailOrPhone" && (
        <EmailOrPhoneStep
          inputValue={inputValue}
          setInputValue={setInputValue}
          inputType={inputType}
          setInputType={setInputType}
          onNext={handleInputSubmit}
          onSignup={handleSignup}
          isProcessing={isProcessing}
          storeSlug={storeSlug}
        />
      )}

      {step === "emailInput" && (
        <EmailInputStep
          phoneNumber={phoneNumber}
          email={email}
          setEmail={setEmail}
          onNext={handleEmailSubmit}
          onBack={resetToInitial}
          isProcessing={isProcessing}
        />
      )}

      {step === "password" && (
        <PasswordStep
          email={email}
          phone={customerData?.phone || phoneNumber}
          password={password}
          setPassword={setPassword}
          onLogin={handleLogin}
          onBack={customerData?.phone && (!customerData.email || customerData.email.trim() === "") ? backToEmailInput : resetToInitial}
          isLoggingIn={isProcessing}
          storeSlug={storeSlug}
        />
      )}

      {step === "loading" && (
        <LoadingStep
          message={isProcessing ? t.auth.checkingAccount : t.auth.processing}
          description={t.auth.pleaseWait}
        />
      )}
    </div>
  );
}