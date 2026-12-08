import { NextResponse, connection } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';

function computeDaysUntilBirthday(dobStr: string, todayStr: string): { daysUntil: number; nextDateStr: string; displayDate: string } {
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [, dm, dd] = dobStr.split('-').map(Number);

  const todayUtc = Date.UTC(ty, tm - 1, td);
  let targetYear = ty;
  let bdayUtc = Date.UTC(targetYear, dm - 1, dd);

  if (bdayUtc < todayUtc) {
    targetYear += 1;
    bdayUtc = Date.UTC(targetYear, dm - 1, dd);
  }

  const daysUntil = Math.round((bdayUtc - todayUtc) / 86400000);
  const nextDateStr = `${targetYear}-${String(dm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  const displayDate = new Date(bdayUtc).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

  return { daysUntil, nextDateStr, displayDate };
}

export async function GET(req: Request) {
  await connection();
  try {
    const session = await getSessionUser(req);
    if (!session?.id || !session?.companyId) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const companyId = session.companyId;
    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const currentYear = parseInt(todayStr.slice(0, 4), 10);

    const [members, wishRows] = await Promise.all([
      query<any[]>(
        `SELECT 
          u.id,
          u.name,
          u.employee_code,
          u.department,
          u.title,
          u.role,
          COALESCE(u.avatar_url, o.photo_url) AS avatar_url,
          COALESCE(u.date_of_birth, CASE WHEN o.status = 'Verified' THEN o.date_of_birth ELSE NULL END) AS dob
         FROM users u
         LEFT JOIN employee_onboarding o ON u.id = o.user_id
         WHERE u.company_id = ?
           AND u.role != 'super'
           AND u.status = 'Active'
           AND (u.deactivation_date IS NULL OR ? < u.deactivation_date)
           AND COALESCE(u.date_of_birth, CASE WHEN o.status = 'Verified' THEN o.date_of_birth ELSE NULL END) IS NOT NULL`,
        [companyId, todayStr]
      ),
      query<any[]>(
        `SELECT 
          bw.id,
          bw.recipient_user_id,
          bw.sender_user_id,
          bw.message,
          bw.created_at,
          s.name AS sender_name,
          COALESCE(s.avatar_url, so.photo_url) AS sender_avatar
         FROM birthday_wishes bw
         JOIN users s ON bw.sender_user_id = s.id
         LEFT JOIN employee_onboarding so ON s.id = so.user_id
         WHERE bw.company_id = ? AND bw.wish_year = ?
         ORDER BY bw.created_at DESC`,
        [companyId, currentYear]
      ),
    ]);

    const wishesByRecipient = new Map<number, any[]>();
    for (const w of wishRows) {
      const list = wishesByRecipient.get(w.recipient_user_id) || [];
      list.push({
        id: w.id,
        senderUserId: w.sender_user_id,
        senderName: w.sender_name,
        senderAvatar: w.sender_avatar || null,
        message: w.message,
        createdAt: String(w.created_at),
      });
      wishesByRecipient.set(w.recipient_user_id, list);
    }

    const upcoming = members
      .map((m) => {
        const dobStr = String(m.dob).split('T')[0];
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return null;
        const { daysUntil, nextDateStr, displayDate } = computeDaysUntilBirthday(dobStr, todayStr);
        const wishes = wishesByRecipient.get(m.id) || [];
        const wishedByMe = wishes.some((w) => w.senderUserId === session.id);

        return {
          userId: m.id,
          name: m.name,
          code: m.employee_code || `EMP-${String(m.id).padStart(3, '0')}`,
          dept: m.department || 'General',
          title: m.title || m.role,
          avatarUrl: m.avatar_url || null,
          dob: dobStr,
          nextBirthday: nextDateStr,
          displayDate,
          daysUntil,
          isToday: daysUntil === 0,
          isSoon: daysUntil <= 2,
          wishes,
          wishedByMe,
        };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => a.daysUntil - b.daysUntil);

    const highlights = upcoming.filter((b: any) => b.daysUntil <= 2);

    return NextResponse.json({
      success: true,
      currentUserId: session.id,
      todayStr,
      highlights,
      upcoming,
    });
  } catch (error: any) {
    console.error('Birthdays GET error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  await connection();
  try {
    const session = await getSessionUser(req);
    if (!session?.id || !session?.companyId) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { recipientUserId, message } = body;

    if (!recipientUserId || !message?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Recipient and wish message are required' },
        { status: 400 }
      );
    }

    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const currentYear = parseInt(todayStr.slice(0, 4), 10);

    const [recipient] = await query<any[]>(
      'SELECT id, name FROM users WHERE id = ? AND company_id = ? LIMIT 1',
      [Number(recipientUserId), session.companyId]
    );
    if (!recipient) {
      return NextResponse.json({ success: false, error: 'Colleague not found' }, { status: 404 });
    }

    const res = await query<any>(
      `INSERT INTO birthday_wishes (company_id, recipient_user_id, sender_user_id, wish_year, message)
       VALUES (?, ?, ?, ?, ?)`,
      [session.companyId, Number(recipientUserId), session.id, currentYear, message.trim()]
    );

    return NextResponse.json({
      success: true,
      id: res.insertId,
      message: `Birthday wish sent to ${recipient.name}!`,
    });
  } catch (error: any) {
    console.error('Birthdays POST error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
