"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus, Search, UserMinus, UserPlus, Users, Loader2, Mail, Copy, Check, Paperclip, AlertCircle, Calendar, ClipboardList, X } from "lucide-react";
import { Avatar, Badge, Btn, Card, Empty, PageHeader, StatusBadge, Table, Td, Th, CoinHRLoader, SectionLoader } from "@/components/ui";
import { Field, Modal, inputCls, useToast } from "@/components/interactive";
import OnboardingForm from "@/components/OnboardingForm";
import type { OnboardingData } from "@/lib/onboarding";
import { DEPARTMENTS } from "@/lib/mock";
import { useRole } from "@/lib/role";
import { fmtDate } from "@/lib/dates";
import { cn } from "@/lib/cn";

function getTodayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function fmtDDMMYYYY(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const parts = dateStr.split("T")[0].split("-");
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return dateStr;
}

interface EmployeeItem {
  id: string;
  code: string;
  name: string;
  email: string;
  phone: string;
  dept: string;
  title: string;
  role: "ADMIN" | "HR" | "EMPLOYEE";
  status: "Active" | "Inactive" | "Pending";
  onboardingStatus?: "Pending" | "Submitted" | "Verified" | "Rejected";
  deactivationDate?: string | null;
  inviteToken?: string | null;
  joined: string;
}

const blank = {
  name: "",
  email: "",
  phone: "",
  dept: "Engineering",
  title: "",
  role: "EMPLOYEE" as EmployeeItem["role"],
  joined: "2026-11-18",
};

export default function EmployeesPage() {
  const role = useRole();
  const toast = useToast();
  const [list, setList] = useState<EmployeeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("All");
  const [status, setStatus] = useState("All");
  const [modal, setModal] = useState<null | { editing: EmployeeItem | null }>(null);
  const [form, setForm] = useState(blank);
  const [deactModal, setDeactModal] = useState<EmployeeItem | null>(null);
  const [deactDate, setDeactDate] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    phone?: string;
    title?: string;
    joined?: string;
  }>({});
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Onboarding Popup Modal state
  const [onbModalEmp, setOnbModalEmp] = useState<EmployeeItem | null>(null);
  const [onbLoading, setOnbLoading] = useState(false);
  const [onbPayload, setOnbPayload] = useState<{ employee: any; onboarding: OnboardingData } | null>(null);

  const openOnboardingModal = async (p: EmployeeItem) => {
    setOnbModalEmp(p);
    setOnbLoading(true);
    setOnbPayload(null);
    try {
      const res = await fetch(`/api/hr/onboarding?userId=${p.id}&_t=${Date.now()}`, { cache: "no-store" });
      const json = await res.json();
      if (json?.success) {
        setOnbPayload({ employee: json.employee, onboarding: json.onboarding });
      } else {
        toast(json?.error || "Failed to load onboarding form");
      }
    } catch {
      toast("Failed to load onboarding form");
    } finally {
      setOnbLoading(false);
    }
  };

  const downloadOnboardingExcel = async (p: EmployeeItem) => {
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      const res = await fetch(`/api/hr/onboarding/export?userId=${p.id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed to export Excel");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName = (p.name || "employee").replace(/[^a-zA-Z0-9_-]/g, "_");
      const safeCode = (p.code || p.id).replace(/[^a-zA-Z0-9_-]/g, "_");
      a.download = `onboarding_${safeCode}_${safeName}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast("Excel downloaded");
    } catch (err: any) {
      toast(err.message || "Excel download failed");
    }
  };

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  const apiBase = role === "hr" ? "/api/hr/employees" : "/api/admin/employees";

  const fetchEmployees = async () => {
    try {
      const res = await fetch(apiBase);
      const data = await res.json();
      if (data?.success && data?.employees) {
        setList(data.employees);
      } else if (!res.ok) {
        console.error("Failed to load employees:", data?.error || res.statusText);
      }
    } catch (err) {
      console.error("Failed to load employees:", err);
    } finally {
      setLoading(false);
    }
  };

  const resendInvite = async (p: EmployeeItem) => {
    setResendingId(p.id);
    try {
      const res = await fetch(`${apiBase}/resend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId: p.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to resend invitation");
      toast(`Invitation email resent to ${p.email}`);
      fetchEmployees();
    } catch (err: any) {
      toast(err.message || "Failed to resend invitation");
    } finally {
      setResendingId(null);
    }
  };

  const copyInviteLink = (p: EmployeeItem) => {
    if (!p.inviteToken) {
      toast("No active token found. Click Resend Email to generate a fresh link.");
      return;
    }
    const link = `${window.location.origin}/accept-invite?token=${p.inviteToken}`;
    navigator.clipboard.writeText(link);
    setCopiedId(p.id);
    toast("Activation link copied to clipboard!");
    setTimeout(() => setCopiedId(null), 2500);
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const shown = list.filter((p) => {
    const today = getTodayIST();
    const isScheduled = Boolean(p.deactivationDate && p.deactivationDate > today && p.status === "Active");
    const isDeactivated = Boolean(p.status === "Inactive" || (p.deactivationDate && p.deactivationDate <= today));

    const matchesQuery = (p.name + " " + p.email + " " + p.code).toLowerCase().includes(q.toLowerCase());
    const matchesDept = dept === "All" || p.dept === dept;

    let matchesStatus = true;
    if (status === "Active") {
      matchesStatus = p.status === "Active" && !isScheduled;
    } else if (status === "Scheduled") {
      matchesStatus = isScheduled;
    } else if (status === "Pending") {
      matchesStatus = p.status === "Pending";
    } else if (status === "Inactive") {
      matchesStatus = isDeactivated;
    }

    return matchesQuery && matchesDept && matchesStatus;
  });

  function openAdd(r: EmployeeItem["role"] = "EMPLOYEE") {
    setFormError(null);
    setFieldErrors({});
    setForm({ ...blank, role: r, dept: r === "HR" ? "HR" : "Engineering" });
    setModal({ editing: null });
  }

  function openEdit(p: EmployeeItem) {
    setFormError(null);
    setFieldErrors({});
    setForm({
      name: p.name,
      email: p.email,
      phone: p.phone === "-" ? "" : p.phone,
      dept: p.dept,
      title: p.title,
      role: p.role,
      joined: p.joined,
    });
    setModal({ editing: p });
  }

  const validateEmployeeForm = (): boolean => {
    const errs: {
      name?: string;
      email?: string;
      phone?: string;
      title?: string;
      joined?: string;
    } = {};

    if (!form.name || form.name.trim().length < 2) {
      errs.name = "Full name is required (min 2 characters).";
    }

    if (!form.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errs.email = "A valid work email is required.";
    }

    if (!form.title || form.title.trim().length < 2) {
      errs.title = "Designation/Job title is required.";
    }

    if (!form.joined || !form.joined.trim()) {
      errs.joined = "Joining date is required.";
    }

    if (form.phone && form.phone.trim().length > 0 && form.phone.trim().length < 7) {
      errs.phone = "Phone number must be at least 7 digits if provided.";
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (!validateEmployeeForm()) {
      toast("Please fix the validation errors before saving.", "warning");
      return;
    }
    setSubmitting(true);
    setFormError(null);

    try {
      if (modal?.editing) {
        const res = await fetch(apiBase, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: modal.editing.id,
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            dept: form.dept,
            title: form.title.trim(),
            role: form.role,
            joined: form.joined,
          }),
        });
        const resJson = await res.json();
        if (!res.ok) {
          const err = resJson.error || "Failed to update employee";
          setFormError(err);
          throw new Error(err);
        }

        toast(resJson.message || "Employee updated successfully");
      } else {
        const res = await fetch(apiBase, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            dept: form.dept,
            title: form.title.trim(),
            role: form.role,
            joined: form.joined,
          }),
        });
        const resJson = await res.json();
        if (!res.ok) {
          const err = resJson.error || "Failed to add employee";
          setFormError(err);
          throw new Error(err);
        }

        toast(
          resJson.message ||
            `${form.role === "HR" ? "HR user" : "Employee"} added to company roster`
        );
      }

      setModal(null);
      fetchEmployees();
    } catch (err: any) {
      toast(err.message || "Operation failed");
    } finally {
      setSubmitting(false);
    }
  }

  function openDeactivate(p: EmployeeItem) {
    setDeactModal(p);
    const today = getTodayIST();
    setDeactDate(p.deactivationDate || today);
  }

  async function handleConfirmDeactivate() {
    if (!deactModal || !deactDate) return;
    setSubmitting(true);
    try {
      const res = await fetch(apiBase, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: deactModal.id,
          deactivationDate: deactDate,
        }),
      });
      const resJson = await res.json();
      if (!res.ok) throw new Error(resJson.error || "Failed to update deactivation date");

      const today = getTodayIST();
      if (deactDate <= today) {
        toast(`${deactModal.name} deactivated successfully`);
      } else {
        toast(`${deactModal.name} scheduled for deactivation from ${fmtDDMMYYYY(deactDate)}`);
      }

      setDeactModal(null);
      fetchEmployees();
    } catch (err: any) {
      toast(err.message || "Failed to deactivate employee", "warning");
    } finally {
      setSubmitting(false);
    }
  }

  async function reactivateEmployee(p: EmployeeItem) {
    setSubmitting(true);
    try {
      const res = await fetch(apiBase, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: p.id,
          status: "Active",
          deactivationDate: null,
        }),
      });
      const resJson = await res.json();
      if (!res.ok) throw new Error(resJson.error || "Failed to reactivate employee");

      toast(`${p.name} reactivated. Full portal access restored.`);
      fetchEmployees();
    } catch (err: any) {
      toast(err.message || "Failed to reactivate employee", "warning");
    } finally {
      setSubmitting(false);
    }
  }

  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm({ ...form, [k]: e.target.value });
    if (fieldErrors[k as keyof typeof fieldErrors]) {
      setFieldErrors((prev) => ({ ...prev, [k]: undefined }));
    }
  };

  useEffect(() => {
    setPage(1);
  }, [q, dept, status, pageSize]);

  const totalItems = shown.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedEmployees = shown.slice(startIndex, startIndex + pageSize);

  const activeCount = list.filter((p) => {
    const today = getTodayIST();
    return p.status === "Active" && (!p.deactivationDate || p.deactivationDate > today);
  }).length;

  return (
    <>
      <PageHeader
        title="Employees"
        desc={`${activeCount} active people in your company.`}
        actions={
          <>
            {role === "admin" && (
              <Btn variant="outline" icon={UserPlus} onClick={() => openAdd("HR")}>
                Add HR
              </Btn>
            )}
            <Btn icon={Plus} onClick={() => openAdd()}>
              Add employee
            </Btn>
          </>
        }
      />

      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-60 flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              className={`${inputCls} pl-9`}
              placeholder="Search by name, email or ID"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <select className={`${inputCls} !w-auto`} value={dept} onChange={(e) => setDept(e.target.value)}>
            <option>All</option>
            {DEPARTMENTS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <select className={`${inputCls} !w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="All">All statuses</option>
            <option value="Active">Active</option>
            <option value="Scheduled">Scheduled Deactivation</option>
            <option value="Pending">Pending</option>
            <option value="Inactive">Deactivated</option>
          </select>
        </div>

        {loading ? (
          <SectionLoader message="Loading employees from database..." />
        ) : shown.length === 0 ? (
          <Empty icon={Users} title="No employees match" desc="Try changing your search term or department filter." />
        ) : (
          <>
            <Table>
            <thead>
              <tr>
                <Th>Employee</Th>
                <Th>ID</Th>
                <Th>Department</Th>
                <Th>Role</Th>
                <Th>Joined</Th>
                <Th>Status</Th>
                <Th>Onboarding</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {paginatedEmployees.map((p) => {
                const today = getTodayIST();
                const isScheduled = Boolean(p.deactivationDate && p.deactivationDate > today && p.status === "Active");
                const isDeactivated = Boolean(p.status === "Inactive" || (p.deactivationDate && p.deactivationDate <= today));

                return (
                  <tr key={p.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar name={p.name} />
                        <div>
                          <p className="font-medium text-slate-900">{p.name}</p>
                          <p className="text-xs text-slate-500">{p.email}</p>
                        </div>
                      </div>
                    </Td>
                    <Td className="font-mono text-xs">{p.code}</Td>
                    <Td>
                      <p>{p.dept}</p>
                      <p className="text-xs text-slate-500">{p.title}</p>
                    </Td>
                    <Td>
                      <StatusBadge
                        s={p.role}
                        label={p.role === "ADMIN" ? "Admin" : p.role === "HR" ? "HR" : "Employee"}
                      />
                    </Td>
                    <Td>{fmtDate(p.joined)}</Td>
                    <Td>
                      {isScheduled ? (
                        <div className="flex flex-col items-start gap-0.5">
                          <Badge tone="amber" dot>
                            Deactivate from {fmtDDMMYYYY(p.deactivationDate)}
                          </Badge>
                          <span className="text-[10px] text-amber-700/80 font-medium pl-1">
                            Active till exit date
                          </span>
                        </div>
                      ) : isDeactivated ? (
                        <div className="flex flex-col items-start gap-0.5">
                          <StatusBadge s="Inactive" label="Deactivated" />
                          {p.deactivationDate && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              From {fmtDDMMYYYY(p.deactivationDate)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <StatusBadge s={p.status} />
                      )}
                    </Td>
                    <Td>
                      {p.role === "EMPLOYEE" ? (
                        <button
                          type="button"
                          onClick={() => openOnboardingModal(p)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border transition cursor-pointer ${
                            p.onboardingStatus === "Verified"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : p.onboardingStatus === "Submitted"
                              ? "border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100"
                              : p.onboardingStatus === "Rejected"
                              ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                              : "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                          }`}
                          title="Click to view or edit onboarding form"
                        >
                          <ClipboardList className="h-3.5 w-3.5" />
                          <span>{p.onboardingStatus || "Pending"}</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </Td>
                    <Td className="text-right">
                      <div className="flex justify-end items-center gap-1">
                        {p.status === "Pending" && (
                          <>
                            <Btn
                              size="sm"
                              variant="ghost"
                              icon={resendingId === p.id ? Loader2 : Mail}
                              disabled={resendingId === p.id}
                              onClick={() => resendInvite(p)}
                              title="Resend invitation email"
                            >
                              {resendingId === p.id ? "Sending..." : "Resend"}
                            </Btn>
                            {p.inviteToken && (
                              <Btn
                                size="sm"
                                variant="ghost"
                                icon={copiedId === p.id ? Check : Copy}
                                onClick={() => copyInviteLink(p)}
                                title="Copy activation link"
                              >
                                {copiedId === p.id ? "Copied" : "Link"}
                              </Btn>
                            )}
                          </>
                        )}
                        <Btn size="sm" variant="ghost" icon={Pencil} onClick={() => openEdit(p)}>
                          Edit
                        </Btn>
                        {p.role !== "ADMIN" && (
                          <>
                            {isScheduled ? (
                              <>
                                <Btn
                                  size="sm"
                                  variant="ghost"
                                  icon={Calendar}
                                  onClick={() => openDeactivate(p)}
                                  title="Change effective deactivation date"
                                >
                                  Change Date
                                </Btn>
                                <Btn
                                  size="sm"
                                  variant="ghost"
                                  className="text-amber-700 hover:text-amber-800"
                                  onClick={() => reactivateEmployee(p)}
                                  title="Cancel scheduled deactivation"
                                >
                                  Cancel
                                </Btn>
                              </>
                            ) : isDeactivated ? (
                              <Btn
                                size="sm"
                                variant="ghost"
                                icon={UserPlus}
                                onClick={() => reactivateEmployee(p)}
                                title="Reactivate employee access"
                              >
                                Reactivate
                              </Btn>
                            ) : (
                              <Btn
                                size="sm"
                                variant="ghost"
                                icon={UserMinus}
                                onClick={() => openDeactivate(p)}
                                title="Deactivate employee with effective date"
                              >
                                Deactivate
                              </Btn>
                            )}
                          </>
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>

          {/* Pagination Toolbar */}
          {totalItems > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-line text-xs text-mute bg-canvas/30">
              <div className="flex items-center gap-3">
                <span>
                  Showing <span className="font-semibold text-ink">{startIndex + 1}</span>–
                  <span className="font-semibold text-ink">
                    {Math.min(startIndex + pageSize, totalItems)}
                  </span>{" "}
                  of <span className="font-semibold text-ink">{totalItems}</span> employees
                </span>
                <div className="flex items-center gap-1.5 pl-2 border-l border-line">
                  <span>Rows:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="rounded border border-line bg-white px-2 py-0.5 text-xs text-ink cursor-pointer focus:outline-pine"
                  >
                    <option value={5}>5</option>
                    <option value={8}>8</option>
                    <option value={12}>12</option>
                    <option value={20}>20</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-2.5 py-1 rounded border border-line bg-white text-ink text-xs font-medium hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  Previous
                </button>
                <span className="px-2 font-medium text-ink">
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="px-2.5 py-1 rounded border border-line bg-white text-ink text-xs font-medium hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </Card>

      {/* Add / Edit Modal */}
      <Modal
        open={!!modal}
        onClose={() => setModal(null)}
        wide
        title={modal?.editing ? "Edit employee" : form.role === "HR" ? "Add HR user" : "Add employee"}
        desc={
          modal?.editing
            ? undefined
            : "An invitation email will be automatically sent with a secure activation link to set their password."
        }
        footer={
          <>
            <Btn variant="outline" onClick={() => setModal(null)}>
              Cancel
            </Btn>
            <Btn type="submit" form="emp-form" disabled={submitting}>
              {submitting ? "Saving..." : modal?.editing ? "Save changes" : "Add to team"}
            </Btn>
          </>
        }
      >
        <form id="emp-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          {formError && (
            <div className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 flex items-start justify-between">
              <div>
                <span className="font-semibold block mb-0.5">Could not save employee:</span>
                <span>{formError}</span>
              </div>
              <button
                type="button"
                onClick={() => setFormError(null)}
                className="text-red-500 hover:text-red-700 font-bold ml-3 text-base leading-none"
              >
                ×
              </button>
            </div>
          )}
          {!modal?.editing && (
            <div className="sm:col-span-2 rounded-lg border border-teal-200 bg-teal-50/70 p-3 text-xs text-teal-950 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Paperclip className="h-4 w-4 text-teal-700 shrink-0" />
                <span>
                  The employee will receive an activation email with active <b>Onboarding Documents</b> attached.
                </span>
              </div>
              <a
                href={`/${role}/documents`}
                target="_blank"
                rel="noreferrer"
                className="text-teal-800 hover:text-teal-950 font-semibold underline shrink-0 ml-2"
              >
                Manage Onboarding Docs &rarr;
              </a>
            </div>
          )}
          <Field label="Full name *">
            <input
              required
              className={cn(inputCls, fieldErrors.name && "border-red-400 focus:ring-red-400")}
              value={form.name}
              onChange={set("name")}
              placeholder="e.g. John Doe"
            />
            {fieldErrors.name && (
              <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1 font-medium">
                <AlertCircle className="h-3 w-3 shrink-0" /> {fieldErrors.name}
              </p>
            )}
          </Field>
          <Field label="Work email *">
            <input
              required
              type="email"
              className={cn(inputCls, fieldErrors.email && "border-red-400 focus:ring-red-400")}
              value={form.email}
              onChange={set("email")}
              placeholder="john@company.com"
            />
            {fieldErrors.email && (
              <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1 font-medium">
                <AlertCircle className="h-3 w-3 shrink-0" /> {fieldErrors.email}
              </p>
            )}
          </Field>
          <Field label="Phone (Optional)">
            <input
              className={cn(inputCls, fieldErrors.phone && "border-red-400 focus:ring-red-400")}
              value={form.phone}
              onChange={set("phone")}
              placeholder="e.g. +91 98765 43210"
            />
            {fieldErrors.phone && (
              <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1 font-medium">
                <AlertCircle className="h-3 w-3 shrink-0" /> {fieldErrors.phone}
              </p>
            )}
          </Field>
          <Field label="Joining date *">
            <input
              required
              type="date"
              className={cn(inputCls, fieldErrors.joined && "border-red-400 focus:ring-red-400")}
              value={form.joined}
              onChange={set("joined")}
            />
            {fieldErrors.joined && (
              <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1 font-medium">
                <AlertCircle className="h-3 w-3 shrink-0" /> {fieldErrors.joined}
              </p>
            )}
          </Field>
          <Field label="Department *">
            <select className={inputCls} value={form.dept} onChange={set("dept")}>
              {DEPARTMENTS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </Field>
          <Field label="Designation *">
            <input
              required
              className={cn(inputCls, fieldErrors.title && "border-red-400 focus:ring-red-400")}
              value={form.title}
              onChange={set("title")}
              placeholder="e.g. Software Engineer"
            />
            {fieldErrors.title && (
              <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1 font-medium">
                <AlertCircle className="h-3 w-3 shrink-0" /> {fieldErrors.title}
              </p>
            )}
          </Field>
        </form>
      </Modal>

      {/* Deactivate confirmation & effective date modal */}
      <Modal
        open={!!deactModal}
        onClose={() => {
          setDeactModal(null);
          setDeactDate("");
        }}
        title={`Deactivate ${deactModal?.name || "employee"}?`}
        desc="Specify the effective deactivation date. All historical attendance, leave, payroll, and document data remain permanently preserved."
        footer={
          <>
            <Btn
              variant="outline"
              onClick={() => {
                setDeactModal(null);
                setDeactDate("");
              }}
            >
              Cancel
            </Btn>
            <Btn
              variant="danger"
              disabled={submitting || !deactDate}
              onClick={handleConfirmDeactivate}
            >
              {submitting ? "Saving..." : "Confirm Deactivation"}
            </Btn>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-950 flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="leading-relaxed space-y-1">
              <p className="font-semibold text-amber-950">Data Retention & Access Policy</p>
              <p className="text-amber-900/90">
                • <b>Preserved Records</b>: Historical attendance, leave logs, payroll history, and documents are kept permanently intact in the system. Nothing is deleted.
              </p>
              <p className="text-amber-900/90">
                • <b>Portal Access</b>: The employee can log in, view records, and mark attendance <b>until</b> the effective deactivation date.
              </p>
              <p className="text-amber-900/90">
                • <b>Deactivation</b>: From that date onwards, login access and attendance punch will be automatically disabled.
              </p>
            </div>
          </div>

          <Field label="Effective Deactivation Date *">
            <input
              type="date"
              required
              className={inputCls}
              value={deactDate}
              onChange={(e) => setDeactDate(e.target.value)}
            />
            <p className="mt-1.5 text-[11px] text-slate-500">
              {(() => {
                const today = getTodayIST();
                if (!deactDate) return "Select the effective date.";
                if (deactDate > today) {
                  return `Scheduled: ${deactModal?.name} stays active with portal access until ${fmtDDMMYYYY(deactDate)}. After that date, they are deactivated.`;
                }
                if (deactDate === today) {
                  return `Immediate: Deactivation takes effect today (${fmtDDMMYYYY(deactDate)}).`;
                }
                return `Retroactive: Account marked as deactivated as of ${fmtDDMMYYYY(deactDate)}.`;
              })()}
            </p>
          </Field>
        </div>
      </Modal>

      {/* Onboarding Popup Modal */}
      {onbModalEmp && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
          onClick={() => setOnbModalEmp(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Onboarding - ${onbModalEmp.name}`}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-t-2xl bg-slate-50 shadow-xl sm:rounded-2xl overflow-hidden"
          >
            <div className="flex items-start justify-between border-b border-slate-200 bg-white px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Onboarding Details — {onbModalEmp.name} ({onbModalEmp.code})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Review submitted details, edit any field, verify &amp; lock, or download Excel.
                </p>
              </div>
              <button
                aria-label="Close"
                onClick={() => setOnbModalEmp(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6">
              {onbLoading || !onbPayload ? (
                <SectionLoader message="Loading employee onboarding form..." />
              ) : (
                <OnboardingForm
                  key={`${onbPayload.employee.id}-${onbPayload.onboarding.status}-${onbPayload.onboarding.verifiedAt || ""}`}
                  mode="hr"
                  employee={onbPayload.employee}
                  initialData={onbPayload.onboarding}
                  onRefresh={async () => {
                    await fetchEmployees();
                    await openOnboardingModal(onbModalEmp);
                  }}
                  onDownloadExcel={() => downloadOnboardingExcel(onbModalEmp)}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
