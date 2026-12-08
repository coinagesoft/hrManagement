"use client";

import { useEffect, useState } from "react";
import { PageHeader, SectionLoader } from "@/components/ui";
import OnboardingForm from "@/components/OnboardingForm";
import type { OnboardingData } from "@/lib/onboarding";

export default function EmployeeOnboardingPage() {
  const [loading, setLoading] = useState(true);
  const [employee, setEmployee] = useState<any>(null);
  const [onboarding, setOnboarding] = useState<OnboardingData | null>(null);

  const fetchOnboarding = async () => {
    try {
      const res = await fetch(`/api/employee/onboarding?_t=${Date.now()}`, { cache: "no-store" });
      const json = await res.json();
      if (json?.success) {
        setEmployee(json.employee);
        setOnboarding(json.onboarding);
      }
    } catch (err) {
      console.error("Failed to load onboarding:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOnboarding();
  }, []);

  return (
    <>
      <PageHeader
        title="Employee Onboarding"
        sub="Complete your personal, family, address, KYC, bank, and education details for HR verification."
      />

      {loading || !employee || !onboarding ? (
        <SectionLoader message="Loading your onboarding form..." />
      ) : (
        <OnboardingForm
          key={`${employee.id}-${onboarding.status}-${onboarding.verifiedAt || ""}`}
          mode="employee"
          employee={employee}
          initialData={onboarding}
          onRefresh={fetchOnboarding}
        />
      )}
    </>
  );
}
