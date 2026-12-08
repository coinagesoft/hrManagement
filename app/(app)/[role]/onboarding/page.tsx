"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useRole } from "@/lib/role";
import EmployeeOnboardingPage from "@/app/employee/onboarding/page";

export default function RoleOnboardingPage() {
  const role = useRole();
  const router = useRouter();

  useEffect(() => {
    if (role !== "employee") {
      router.replace(`/${role}/employees`);
    }
  }, [role, router]);

  if (role === "employee") {
    return <EmployeeOnboardingPage />;
  }

  return null;
}
