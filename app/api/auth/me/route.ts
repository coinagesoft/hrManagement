import { NextResponse, connection } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';

export async function GET(req: Request) {
  await connection();
  try {
    const session = await getSessionUser(req);
    if (!session) {
      return NextResponse.json({ authenticated: false, user: null }, { status: 401 });
    }

    // Refresh user state from database
    const users = await query<any[]>(
      `SELECT u.id, u.company_id, u.employee_code, u.name, u.email, u.role, u.department, u.title, u.phone, u.status, u.deactivation_date,
              COALESCE(u.avatar_url, o.photo_url) AS avatar_url,
              COALESCE(u.date_of_birth, o.date_of_birth) AS date_of_birth,
              c.name AS company_name
       FROM users u
       LEFT JOIN companies c ON u.company_id = c.id
       LEFT JOIN employee_onboarding o ON u.id = o.user_id
       WHERE u.id = ?
       LIMIT 1`,
      [session.id]
    );

    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const u = users?.[0];
    const deactDate = u?.deactivation_date
      ? (u.deactivation_date instanceof Date
          ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(u.deactivation_date)
          : String(u.deactivation_date).split('T')[0])
      : null;

    if (!users || users.length === 0 || u.status === 'Inactive' || (deactDate && todayStr >= deactDate)) {
      return NextResponse.json({ authenticated: false, user: null }, { status: 401 });
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        id: u.id,
        companyId: u.company_id,
        companyName: u.company_name,
        employeeCode: u.employee_code,
        name: u.name,
        email: u.email,
        role: u.role,
        department: u.department,
        title: u.title,
        phone: u.phone,
        avatarUrl: u.avatar_url || null,
        dateOfBirth: u.date_of_birth ? String(u.date_of_birth).split('T')[0] : null,
      },
    });
  } catch (err: any) {
    console.error('Session error:', err);
    return NextResponse.json({ authenticated: false, error: 'Database check failed' }, { status: 500 });
  }
}
