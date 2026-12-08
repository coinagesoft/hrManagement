import { NextResponse, connection } from 'next/server';
import fs from 'fs';
import path from 'path';
import { requireAuth } from '@/lib/auth';
import { query } from '@/lib/db';
import { generateLetterheadPdf } from '@/lib/letterhead-pdf';
import { sendEmployeeDocumentEmail } from '@/lib/email';

export async function POST(req: Request) {
  await connection();
  try {
    const auth = await requireAuth(req, ['hr', 'admin', 'super']);
    if (auth.errorResponse) return auth.errorResponse;
    const session = auth.user;
    const companyId = session.companyId;

    const body = await req.json();
    const {
      userId,
      requestId,
      templateId,
      title,
      folderCategory = 'Letters & Requests',
      content,
      sendEmail = true,
    } = body;

    if (!userId || !title?.trim() || !content?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Employee, document title, and content are required' },
        { status: 400 }
      );
    }

    const [emp] = await query<any[]>(
      `SELECT u.id, u.name, u.email, u.employee_code, c.name AS company_name
       FROM users u
       LEFT JOIN companies c ON u.company_id = c.id
       WHERE u.id = ? AND u.company_id = ? LIMIT 1`,
      [Number(userId), companyId]
    );

    if (!emp) {
      return NextResponse.json({ success: false, error: 'Employee not found' }, { status: 404 });
    }

    let tpl: any = null;
    if (templateId) {
      const [tRow] = await query<any[]>(
        'SELECT * FROM document_templates WHERE id = ? AND company_id = ? LIMIT 1',
        [Number(templateId), companyId]
      );
      tpl = tRow || null;
    }

    const pdfBuffer = await generateLetterheadPdf({
      templateFileUrl: tpl?.file_url || null,
      templateFileType: tpl?.file_type || null,
      layoutMode: tpl?.layout_mode || 'header',
      title: title.trim(),
      content: content.trim(),
      companyName: emp.company_name || session.companyName || 'Company',
      employeeName: emp.name,
    });

    const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'documents');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const safeTitle = title.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
    const safeEmp = (emp.employee_code || emp.name || 'emp').replace(/[^a-zA-Z0-9._-]/g, '_');
    const fileName = `${safeTitle}_${safeEmp}.pdf`;
    const uniqueFileName = `${Date.now()}_${fileName}`;
    const fullPath = path.join(uploadDir, uniqueFileName);
    fs.writeFileSync(fullPath, pdfBuffer);

    const publicFileUrl = `/uploads/documents/${uniqueFileName}`;
    const fileSizeKb = Math.max(1, Math.round(pdfBuffer.length / 1024));
    const fileSizeStr = fileSizeKb >= 1024 ? `${(fileSizeKb / 1024).toFixed(1)} MB` : `${fileSizeKb} KB`;
    const todayStr = new Date().toISOString().split('T')[0];

    let docId = requestId ? Number(requestId) : null;

    if (docId) {
      await query(
        `UPDATE documents
         SET kind = ?, folder_category = ?, status = 'Issued', file_name = ?, file_size = ?, file_type = 'pdf', file_url = ?, note = ?
         WHERE id = ? AND company_id = ?`,
        [
          title.trim(),
          folderCategory,
          fileName,
          fileSizeStr,
          publicFileUrl,
          `Issued using template${tpl ? ` (${tpl.name})` : ''}`,
          docId,
          companyId,
        ]
      );
    } else {
      const insertRes = await query<any>(
        `INSERT INTO documents (company_id, user_id, kind, folder_category, requested_by, status, date, note, file_name, file_size, file_type, file_url)
         VALUES (?, ?, ?, ?, ?, 'Issued', ?, ?, ?, ?, 'pdf', ?)`,
        [
          companyId,
          emp.id,
          title.trim(),
          folderCategory,
          session.role === 'admin' ? 'admin' : 'hr',
          todayStr,
          `Issued using template${tpl ? ` (${tpl.name})` : ''}`,
          fileName,
          fileSizeStr,
          publicFileUrl,
        ]
      );
      docId = insertRes.insertId;
    }

    let emailResult: { success: boolean; mode: string; error?: string } = { success: false, mode: 'skipped' };
    if (sendEmail && emp.email) {
      emailResult = await sendEmployeeDocumentEmail({
        toEmail: emp.email,
        employeeName: emp.name,
        companyName: emp.company_name || session.companyName || 'Company',
        documentTitle: title.trim(),
        content: content.trim(),
        attachmentFilename: fileName,
        attachmentBuffer: pdfBuffer,
      });
    }

    await query(
      `INSERT INTO audit_logs (company_id, user_id, user_name, action, tone, detail, created_at)
       VALUES (?, ?, ?, 'Document issued from template', 'green', ?, NOW())`,
      [
        companyId,
        session.id,
        session.name,
        `Issued "${title.trim()}" to ${emp.name} (${emp.email}) via Portal${emailResult.success ? ' & Email' : ''}.`,
      ]
    ).catch(() => {});

    return NextResponse.json({
      success: true,
      id: docId,
      fileUrl: publicFileUrl,
      emailSent: emailResult.success,
      emailMode: emailResult.mode,
      message: emailResult.success
        ? `"${title.trim()}" generated and sent to ${emp.name}'s Portal & Email (${emp.email})!`
        : `"${title.trim()}" generated and shared in ${emp.name}'s Portal!`,
    });
  } catch (error: any) {
    console.error('Issue document from template error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
