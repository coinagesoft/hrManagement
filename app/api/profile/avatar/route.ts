import { NextResponse, connection } from 'next/server';
import fs from 'fs';
import path from 'path';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';

function saveAvatarToPublic(userId: number, dataUrl: string): string {
  if (!dataUrl || !dataUrl.startsWith('data:')) return dataUrl;
  try {
    const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'avatars');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return dataUrl;

    const mime = match[1].toLowerCase();
    let ext = 'png';
    if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
    else if (mime.includes('webp')) ext = 'webp';

    const buffer = Buffer.from(match[2], 'base64');
    const fileName = `u${userId}_${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(uploadDir, fileName), buffer);
    return `/uploads/avatars/${fileName}`;
  } catch (err) {
    console.error('Failed to save avatar:', err);
    return dataUrl;
  }
}

export async function POST(req: Request) {
  await connection();
  try {
    const session = await getSessionUser(req);
    if (!session?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { avatarUrl, dateOfBirth } = body;

    const updates: string[] = [];
    const params: any[] = [];
    let finalAvatarUrl: string | undefined = undefined;

    if (avatarUrl !== undefined) {
      finalAvatarUrl = avatarUrl ? saveAvatarToPublic(session.id, String(avatarUrl)) : '';
      updates.push('avatar_url = ?');
      params.push(finalAvatarUrl || null);
    }

    if (dateOfBirth !== undefined) {
      updates.push('date_of_birth = ?');
      params.push(dateOfBirth || null);
    }

    if (updates.length === 0) {
      return NextResponse.json({ success: false, error: 'Nothing to update' }, { status: 400 });
    }

    params.push(session.id);
    await query(`UPDATE users SET ${updates.join(', ')}, updated_at = NOW() WHERE id = ?`, params);

    if (finalAvatarUrl !== undefined) {
      await query(
        'UPDATE employee_onboarding SET photo_url = ? WHERE user_id = ?',
        [finalAvatarUrl || null, session.id]
      ).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      avatarUrl: finalAvatarUrl ?? null,
      dateOfBirth: dateOfBirth ?? undefined,
      message: 'Profile updated successfully',
    });
  } catch (error: any) {
    console.error('Profile avatar POST error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  await connection();
  try {
    const session = await getSessionUser(req);
    if (!session?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    await query('UPDATE users SET avatar_url = NULL, updated_at = NOW() WHERE id = ?', [session.id]);
    return NextResponse.json({ success: true, avatarUrl: null, message: 'Profile picture removed' });
  } catch (error: any) {
    console.error('Profile avatar DELETE error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
