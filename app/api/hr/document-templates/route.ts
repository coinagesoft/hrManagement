import { NextResponse, connection } from 'next/server';
import fs from 'fs';
import path from 'path';
import { requireAuth } from '@/lib/auth';
import { query } from '@/lib/db';

function saveTemplateFileToPublic(fileName: string, base64Url: string): string {
  try {
    const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'templates');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    const match = base64Url.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return base64Url;

    const buffer = Buffer.from(match[2], 'base64');
    const cleanName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const uniqueName = `${Date.now()}_${cleanName}`;
    const fullPath = path.join(uploadDir, uniqueName);
    fs.writeFileSync(fullPath, buffer);
    return `/uploads/templates/${uniqueName}`;
  } catch (err) {
    console.error('Failed to save template file:', err);
    return base64Url;
  }
}

export async function GET(req: Request) {
  await connection();
  try {
    const auth = await requireAuth(req, ['hr', 'admin', 'super']);
    if (auth.errorResponse) return auth.errorResponse;
    const companyId = auth.user.companyId;

    const rows = await query<any[]>(
      `SELECT id, name, category, file_name, file_type, file_url, layout_mode, default_content, created_at
       FROM document_templates
       WHERE company_id = ?
       ORDER BY id DESC`,
      [companyId]
    );

    const templates = rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category || 'Letters & Requests',
      fileName: r.file_name,
      fileType: r.file_type,
      fileUrl: r.file_url,
      layoutMode: r.layout_mode || 'header',
      defaultContent: r.default_content || '',
      createdAt: r.created_at,
    }));

    return NextResponse.json({ success: true, templates });
  } catch (error: any) {
    console.error('Document templates GET error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  await connection();
  try {
    const auth = await requireAuth(req, ['hr', 'admin', 'super']);
    if (auth.errorResponse) return auth.errorResponse;
    const session = auth.user;
    const companyId = session.companyId;

    const body = await req.json();
    const { name, category, fileName, fileUrl, layoutMode, defaultContent } = body;

    if (!name?.trim() || !fileUrl) {
      return NextResponse.json(
        { success: false, error: 'Template name and letterhead file (PNG/JPG/PDF) are required' },
        { status: 400 }
      );
    }

    const cleanFileName = fileName || `${name.trim()}.png`;
    const ext = cleanFileName.split('.').pop()?.toLowerCase() || 'png';
    const publicUrl = String(fileUrl).startsWith('data:')
      ? saveTemplateFileToPublic(cleanFileName, fileUrl)
      : fileUrl;

    const res = await query<any>(
      `INSERT INTO document_templates (company_id, name, category, file_name, file_type, file_url, layout_mode, default_content, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        name.trim(),
        category || 'Letters & Requests',
        cleanFileName,
        ext,
        publicUrl,
        layoutMode === 'full_page' ? 'full_page' : 'header',
        defaultContent?.trim() || null,
        session.id,
      ]
    );

    return NextResponse.json({
      success: true,
      message: `Template "${name.trim()}" uploaded successfully`,
      id: res.insertId,
    });
  } catch (error: any) {
    console.error('Document templates POST error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  await connection();
  try {
    const auth = await requireAuth(req, ['hr', 'admin', 'super']);
    if (auth.errorResponse) return auth.errorResponse;
    const companyId = auth.user.companyId;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'Template ID is required' }, { status: 400 });
    }

    await query('DELETE FROM document_templates WHERE id = ? AND company_id = ?', [Number(id), companyId]);
    return NextResponse.json({ success: true, message: 'Template deleted' });
  } catch (error: any) {
    console.error('Document templates DELETE error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
