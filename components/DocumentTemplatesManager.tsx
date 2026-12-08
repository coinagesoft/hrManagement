"use client";

import React, { useEffect, useState } from "react";
import {
  FileText,
  Plus,
  Trash2,
  Upload,
  Send,
  Eye,
  Mail,
  CheckCircle2,
  Loader2,
  LayoutTemplate,
} from "lucide-react";
import { Badge, Btn, Card, CardHeader, SectionLoader } from "@/components/ui";
import { Field, Modal, inputCls, useToast } from "@/components/interactive";

export interface DocumentTemplateItem {
  id: number;
  name: string;
  category: string;
  fileName: string;
  fileType: string;
  fileUrl: string;
  layoutMode: "header" | "full_page";
  defaultContent: string;
  createdAt: string;
}

interface EmployeeOption {
  id: number;
  name: string;
  code: string;
  department: string;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

export default function DocumentTemplatesManager({
  employees,
  onOpenCompose,
}: {
  employees: EmployeeOption[];
  onOpenCompose: (template?: DocumentTemplateItem) => void;
}) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<DocumentTemplateItem[]>([]);
  const [showUpload, setShowUpload] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Upload form
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Letters & Requests");
  const [layoutMode, setLayoutMode] = useState<"header" | "full_page">("header");
  const [defaultContent, setDefaultContent] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const fetchTemplates = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/hr/document-templates?_t=${Date.now()}`, { cache: "no-store" });
      const json = await res.json();
      if (json?.success) {
        setTemplates(json.templates || []);
      }
    } catch (err) {
      console.error("Failed to fetch templates:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  const handleUploadTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !selectedFile) {
      toast("Please enter a template name and select a letterhead file (PNG, JPG, or PDF)");
      return;
    }

    setUploading(true);
    try {
      const base64 = await readFileAsBase64(selectedFile);
      const res = await fetch("/api/hr/document-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          category,
          layoutMode,
          defaultContent,
          fileName: selectedFile.name,
          fileUrl: base64,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed");

      toast(json.message || "Template uploaded successfully");
      setShowUpload(false);
      setName("");
      setDefaultContent("");
      setSelectedFile(null);
      await fetchTemplates();
    } catch (err: any) {
      toast(err.message || "Failed to upload template");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (tpl: DocumentTemplateItem) => {
    if (!confirm(`Delete template "${tpl.name}"?`)) return;
    try {
      const res = await fetch(`/api/hr/document-templates?id=${tpl.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
      toast("Template deleted");
      await fetchTemplates();
    } catch (err: any) {
      toast(err.message || "Delete failed");
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Company Letterheads & Document Templates"
          desc="Upload your company letterhead (PNG, JPG, or PDF). Select a template when sending letters so documents are generated on your letterhead and delivered to the employee's portal and registered email."
          action={
            <div className="flex items-center gap-2">
              <Btn variant="outline" size="sm" icon={Send} onClick={() => onOpenCompose()}>
                Compose &amp; Send Document
              </Btn>
              <Btn size="sm" icon={Plus} onClick={() => setShowUpload(true)}>
                Upload Template
              </Btn>
            </div>
          }
        />

        {loading ? (
          <SectionLoader message="Loading company templates..." />
        ) : templates.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <LayoutTemplate className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">No Letterhead Templates Uploaded</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Upload your company letterhead image (PNG/JPG) or PDF template once, then use it to generate and send Experience Letters, Salary Certificates, or Offer Letters to employees.
            </p>
            <Btn size="sm" icon={Upload} onClick={() => setShowUpload(true)}>
              Upload First Template
            </Btn>
          </div>
        ) : (
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-2xs hover:border-blue-300 transition"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-semibold text-slate-900 text-sm">{tpl.name}</h4>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <Badge tone="blue">{tpl.fileType.toUpperCase()}</Badge>
                        <Badge tone="slate">
                          {tpl.layoutMode === "full_page" ? "Full-Page Letterhead" : "Top Header Banner"}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  {tpl.fileType !== "pdf" && tpl.fileUrl && (
                    <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-2 flex items-center justify-center h-24 overflow-hidden">
                      <img
                        src={tpl.fileUrl}
                        alt={tpl.name}
                        className="max-h-20 w-auto object-contain"
                      />
                    </div>
                  )}

                  {tpl.defaultContent && (
                    <p className="mt-2.5 text-[11px] text-slate-500 line-clamp-2">
                      Default text: {tpl.defaultContent}
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <a
                      href={tpl.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" /> View
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDelete(tpl)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="Delete template"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <Btn size="sm" icon={Send} onClick={() => onOpenCompose(tpl)}>
                    Use &amp; Send
                  </Btn>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Upload Template Modal */}
      <Modal
        open={showUpload}
        onClose={() => setShowUpload(false)}
        title="Upload Company Letterhead / Template"
        desc="Upload an image (PNG/JPG) or PDF letterhead to stamp official HR letters."
        footer={
          <>
            <Btn variant="outline" onClick={() => setShowUpload(false)}>
              Cancel
            </Btn>
            <Btn type="submit" form="upload-template-form" disabled={uploading}>
              {uploading ? "Uploading..." : "Save Template"}
            </Btn>
          </>
        }
      >
        <form id="upload-template-form" className="space-y-4" onSubmit={handleUploadTemplate}>
          <Field label="Template Name *">
            <input
              type="text"
              required
              placeholder="e.g. Official Company Letterhead, Experience Letter"
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Default Category">
              <select
                className={inputCls}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="Letters & Requests">Letters &amp; Requests</option>
                <option value="Employment & Experience">Employment &amp; Experience</option>
                <option value="Payroll & Tax">Payroll &amp; Tax</option>
                <option value="General Documents">General Documents</option>
              </select>
            </Field>

            <Field label="Letterhead Layout">
              <select
                className={inputCls}
                value={layoutMode}
                onChange={(e) => setLayoutMode(e.target.value as "header" | "full_page")}
              >
                <option value="header">Header Banner (Top of A4)</option>
                <option value="full_page">Full-Page Background</option>
              </select>
            </Field>
          </div>

          <Field label="Letterhead File (PNG, JPG, or PDF) *">
            <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 cursor-pointer hover:border-blue-400 hover:bg-blue-50/40 transition">
              <Upload className="h-6 w-6 text-slate-500 mb-1.5" />
              <span className="text-xs font-medium text-slate-700">
                {selectedFile ? selectedFile.name : "Click to select letterhead PNG, JPG, or PDF"}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/jpg,.pdf"
                className="hidden"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
            </label>
          </Field>

          <Field label="Default Starter Content (optional)" hint="Pre-fills the message box when HR selects this template.">
            <textarea
              rows={4}
              className={inputCls}
              placeholder="To Whomsoever It May Concern,&#10;&#10;This is to certify that..."
              value={defaultContent}
              onChange={(e) => setDefaultContent(e.target.value)}
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
