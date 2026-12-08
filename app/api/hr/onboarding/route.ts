import { NextResponse, connection } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { query } from '@/lib/db';
import { rowToOnboardingData, saveOnboardingFileToPublic } from '@/lib/onboarding';

export async function GET(req: Request) {
  await connection();
  try {
    const auth = await requireAuth(req, ['hr', 'admin', 'super']);
    if (auth.errorResponse) return auth.errorResponse;
    const session = auth.user;
    const companyId = session.companyId;

    const { searchParams } = new URL(req.url);
    const targetUserId = searchParams.get('userId');

    if (targetUserId) {
      const [uRow] = await query<any[]>(
        'SELECT id, name, email, phone, employee_code, department, title, joined_date FROM users WHERE id = ? AND company_id = ? LIMIT 1',
        [Number(targetUserId), companyId]
      );
      if (!uRow) {
        return NextResponse.json({ success: false, error: 'Employee not found' }, { status: 404 });
      }

      const [oRow] = await query<any[]>(
        `SELECT o.*, v.name AS verified_by_name
         FROM employee_onboarding o
         LEFT JOIN users v ON o.verified_by = v.id
         WHERE o.user_id = ? AND o.company_id = ? LIMIT 1`,
        [Number(targetUserId), companyId]
      );

      return NextResponse.json({
        success: true,
        employee: {
          id: uRow.id,
          name: uRow.name,
          email: uRow.email,
          code: uRow.employee_code || `EMP-${String(uRow.id).padStart(3, '0')}`,
          dept: uRow.department || 'General',
          title: uRow.title || 'Team Member',
          joined: uRow.joined_date ? String(uRow.joined_date).split('T')[0] : '',
        },
        onboarding: rowToOnboardingData(oRow, {
          name: uRow.name,
          email: uRow.email,
          phone: uRow.phone || '',
        }),
      });
    }

    // Return list of all employees and their onboarding summary
    const rows = await query<any[]>(
      `SELECT 
        u.id AS user_id,
        u.name AS employee_name,
        u.email AS employee_email,
        u.phone AS employee_phone,
        u.employee_code,
        u.department,
        u.title,
        u.status AS user_status,
        u.joined_date,
        o.*,
        v.name AS verified_by_name
       FROM users u
       LEFT JOIN employee_onboarding o ON u.id = o.user_id
       LEFT JOIN users v ON o.verified_by = v.id
       WHERE u.company_id = ? AND u.role = 'employee'
       ORDER BY 
         CASE COALESCE(o.status, 'Pending')
           WHEN 'Submitted' THEN 1
           WHEN 'Pending' THEN 2
           WHEN 'Rejected' THEN 3
           WHEN 'Verified' THEN 4
         END ASC,
         u.id DESC`,
      [companyId]
    );

    const records = rows.map((r) => ({
      userId: r.user_id,
      code: r.employee_code || `EMP-${String(r.user_id).padStart(3, '0')}`,
      name: r.employee_name,
      email: r.employee_email,
      dept: r.department || 'General',
      title: r.title || 'Team Member',
      userStatus: r.user_status,
      joined: r.joined_date ? String(r.joined_date).split('T')[0] : '',
      onboarding: rowToOnboardingData(r.id ? r : null, {
        name: r.employee_name,
        email: r.employee_email,
        phone: r.employee_phone || '',
      }),
    }));

    return NextResponse.json({
      success: true,
      records,
    });
  } catch (error: any) {
    console.error('HR onboarding GET error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  await connection();
  try {
    const auth = await requireAuth(req, ['hr', 'admin', 'super']);
    if (auth.errorResponse) return auth.errorResponse;
    const session = auth.user;
    const companyId = session.companyId;

    const body = await req.json();
    const targetUserId = Number(body.userId);
    const data = body.data || body;

    if (!targetUserId) {
      return NextResponse.json({ success: false, error: 'Employee userId is required' }, { status: 400 });
    }

    const [uRow] = await query<any[]>(
      'SELECT id, name FROM users WHERE id = ? AND company_id = ? LIMIT 1',
      [targetUserId, companyId]
    );
    if (!uRow) {
      return NextResponse.json({ success: false, error: 'Employee not found' }, { status: 404 });
    }

    const [existing] = await query<any[]>(
      'SELECT id, status FROM employee_onboarding WHERE user_id = ? LIMIT 1',
      [targetUserId]
    );

    const photoUrl = saveOnboardingFileToPublic(`u${targetUserId}_photo`, data.photoUrl);
    const aadhaarDocUrl = saveOnboardingFileToPublic(`u${targetUserId}_aadhaar`, data.aadhaarDocUrl);
    const panDocUrl = saveOnboardingFileToPublic(`u${targetUserId}_pan`, data.panDocUrl);
    const idProofDocUrl = saveOnboardingFileToPublic(`u${targetUserId}_idproof`, data.idProofDocUrl);
    const cancelledChequeUrl = saveOnboardingFileToPublic(`u${targetUserId}_cheque`, data.cancelledChequeUrl);
    const experienceDocUrl = saveOnboardingFileToPublic(`u${targetUserId}_exp`, data.experienceDocUrl);

    const rawEducations = Array.isArray(data.educations) && data.educations.length > 0
      ? data.educations.slice(0, 3)
      : [{
          qualification: data.highestQualification || '',
          institution: data.institutionName || '',
          passingYear: data.passingYear || '',
          percentage: '',
          docUrl: data.educationDocUrl || '',
        }];

    const educations = rawEducations.map((ed: any, idx: number) => ({
      qualification: ed?.qualification?.trim() || '',
      institution: ed?.institution?.trim() || '',
      passingYear: ed?.passingYear?.trim() || '',
      percentage: ed?.percentage?.trim() || '',
      docUrl: saveOnboardingFileToPublic(`u${targetUserId}_edu_${idx + 1}`, ed?.docUrl) || '',
    }));

    const primaryEdu = educations[0] || { qualification: '', institution: '', passingYear: '', docUrl: '' };
    const educationDocUrl = primaryEdu.docUrl || saveOnboardingFileToPublic(`u${targetUserId}_edu`, data.educationDocUrl);

    const currentStatus = existing?.status || data.status || 'Pending';

    const params = [
      companyId,
      targetUserId,
      currentStatus,
      data.fullName?.trim() || null,
      data.dateOfBirth || null,
      data.gender || null,
      data.bloodGroup || null,
      data.maritalStatus || null,
      data.nationality || 'Indian',
      data.personalEmail?.trim() || null,
      data.phone?.trim() || null,
      data.alternatePhone?.trim() || null,
      photoUrl || null,
      data.fatherName?.trim() || null,
      data.fatherOccupation?.trim() || null,
      data.motherName?.trim() || null,
      data.motherOccupation?.trim() || null,
      data.emergencyContactName?.trim() || null,
      data.emergencyContactRelation?.trim() || null,
      data.emergencyContactPhone?.trim() || null,
      data.currentAddress?.trim() || null,
      data.currentCity?.trim() || null,
      data.currentState?.trim() || null,
      data.currentPincode?.trim() || null,
      data.sameAsCurrent ? 1 : 0,
      data.permanentAddress?.trim() || null,
      data.permanentCity?.trim() || null,
      data.permanentState?.trim() || null,
      data.permanentPincode?.trim() || null,
      data.aadhaarNumber?.trim() || null,
      aadhaarDocUrl || null,
      data.panNumber?.trim()?.toUpperCase() || null,
      panDocUrl || null,
      data.passportNumber?.trim() || null,
      data.idProofType || null,
      data.idProofNumber?.trim() || null,
      idProofDocUrl || null,
      data.bankName?.trim() || null,
      data.accountHolderName?.trim() || null,
      data.accountNumber?.trim() || null,
      data.ifscCode?.trim()?.toUpperCase() || null,
      data.bankBranch?.trim() || null,
      data.uanNumber?.trim() || null,
      cancelledChequeUrl || null,
      primaryEdu.qualification || data.highestQualification?.trim() || null,
      primaryEdu.institution || data.institutionName?.trim() || null,
      primaryEdu.passingYear || data.passingYear?.trim() || null,
      data.previousEmployer?.trim() || null,
      data.previousDesignation?.trim() || null,
      data.totalExperience?.trim() || null,
      educationDocUrl || null,
      JSON.stringify(educations),
      experienceDocUrl || null,
      data.declarationAccepted ? 1 : 0,
    ];

    await query(
      `INSERT INTO employee_onboarding (
        company_id, user_id, status,
        full_name, date_of_birth, gender, blood_group, marital_status, nationality,
        personal_email, phone, alternate_phone, photo_url,
        father_name, father_occupation, mother_name, mother_occupation,
        emergency_contact_name, emergency_contact_relation, emergency_contact_phone,
        current_address, current_city, current_state, current_pincode, same_as_current,
        permanent_address, permanent_city, permanent_state, permanent_pincode,
        aadhaar_number, aadhaar_doc_url, pan_number, pan_doc_url, passport_number,
        id_proof_type, id_proof_number, id_proof_doc_url,
        bank_name, account_holder_name, account_number, ifsc_code, bank_branch, uan_number, cancelled_cheque_url,
        highest_qualification, institution_name, passing_year,
        previous_employer, previous_designation, total_experience,
        education_doc_url, educations_json, experience_doc_url, declaration_accepted
      ) VALUES (
        ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?
      )
      ON DUPLICATE KEY UPDATE
        full_name = VALUES(full_name),
        date_of_birth = VALUES(date_of_birth),
        gender = VALUES(gender),
        blood_group = VALUES(blood_group),
        marital_status = VALUES(marital_status),
        nationality = VALUES(nationality),
        personal_email = VALUES(personal_email),
        phone = VALUES(phone),
        alternate_phone = VALUES(alternate_phone),
        photo_url = VALUES(photo_url),
        father_name = VALUES(father_name),
        father_occupation = VALUES(father_occupation),
        mother_name = VALUES(mother_name),
        mother_occupation = VALUES(mother_occupation),
        emergency_contact_name = VALUES(emergency_contact_name),
        emergency_contact_relation = VALUES(emergency_contact_relation),
        emergency_contact_phone = VALUES(emergency_contact_phone),
        current_address = VALUES(current_address),
        current_city = VALUES(current_city),
        current_state = VALUES(current_state),
        current_pincode = VALUES(current_pincode),
        same_as_current = VALUES(same_as_current),
        permanent_address = VALUES(permanent_address),
        permanent_city = VALUES(permanent_city),
        permanent_state = VALUES(permanent_state),
        permanent_pincode = VALUES(permanent_pincode),
        aadhaar_number = VALUES(aadhaar_number),
        aadhaar_doc_url = VALUES(aadhaar_doc_url),
        pan_number = VALUES(pan_number),
        pan_doc_url = VALUES(pan_doc_url),
        passport_number = VALUES(passport_number),
        id_proof_type = VALUES(id_proof_type),
        id_proof_number = VALUES(id_proof_number),
        id_proof_doc_url = VALUES(id_proof_doc_url),
        bank_name = VALUES(bank_name),
        account_holder_name = VALUES(account_holder_name),
        account_number = VALUES(account_number),
        ifsc_code = VALUES(ifsc_code),
        bank_branch = VALUES(bank_branch),
        uan_number = VALUES(uan_number),
        cancelled_cheque_url = VALUES(cancelled_cheque_url),
        highest_qualification = VALUES(highest_qualification),
        institution_name = VALUES(institution_name),
        passing_year = VALUES(passing_year),
        previous_employer = VALUES(previous_employer),
        previous_designation = VALUES(previous_designation),
        total_experience = VALUES(total_experience),
        education_doc_url = VALUES(education_doc_url),
        educations_json = VALUES(educations_json),
        experience_doc_url = VALUES(experience_doc_url),
        declaration_accepted = VALUES(declaration_accepted),
        updated_at = NOW()`,
      params
    );

    if (data.dateOfBirth || photoUrl) {
      await query(
        `UPDATE users SET
          date_of_birth = COALESCE(?, date_of_birth),
          avatar_url = COALESCE(NULLIF(?, ''), avatar_url)
         WHERE id = ?`,
        [data.dateOfBirth || null, photoUrl || '', targetUserId]
      ).catch(() => {});
    }

    await query(
      `INSERT INTO audit_logs (company_id, user_id, user_name, action, tone, detail, created_at)
       VALUES (?, ?, ?, 'Onboarding updated by HR', 'blue', ?, NOW())`,
      [companyId, session.id, session.name, `${session.name} edited onboarding details for ${uRow.name}.`]
    ).catch(() => {});

    return NextResponse.json({
      success: true,
      message: `Onboarding details saved for ${uRow.name}.`,
    });
  } catch (error: any) {
    console.error('HR onboarding PUT error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  await connection();
  try {
    const auth = await requireAuth(req, ['hr', 'admin', 'super']);
    if (auth.errorResponse) return auth.errorResponse;
    const session = auth.user;
    const companyId = session.companyId;

    const body = await req.json();
    const { userId, action, remarks } = body;

    if (!userId || !['verify', 'reject', 'reopen'].includes(action)) {
      return NextResponse.json({ success: false, error: 'Valid userId and action (verify | reject | reopen) required' }, { status: 400 });
    }

    const [uRow] = await query<any[]>(
      'SELECT id, name, email, phone FROM users WHERE id = ? AND company_id = ? LIMIT 1',
      [Number(userId), companyId]
    );
    if (!uRow) {
      return NextResponse.json({ success: false, error: 'Employee not found' }, { status: 404 });
    }

    // Ensure row exists
    await query(
      `INSERT IGNORE INTO employee_onboarding (company_id, user_id, full_name, personal_email, phone, status)
       VALUES (?, ?, ?, ?, ?, 'Pending')`,
      [companyId, Number(userId), uRow.name, uRow.email, uRow.phone || null]
    );

    if (action === 'verify') {
      await query(
        `UPDATE employee_onboarding
         SET status = 'Verified', verified_at = NOW(), verified_by = ?, hr_remarks = ?, updated_at = NOW()
         WHERE user_id = ? AND company_id = ?`,
        [session.id, remarks?.trim() || null, Number(userId), companyId]
      );

      // Sync verified Date of Birth (and photo if user has no avatar yet) to users table
      await query(
        `UPDATE users u
         JOIN employee_onboarding o ON u.id = o.user_id
         SET u.date_of_birth = COALESCE(o.date_of_birth, u.date_of_birth),
             u.avatar_url = COALESCE(u.avatar_url, NULLIF(o.photo_url, ''))
         WHERE u.id = ? AND u.company_id = ?`,
        [Number(userId), companyId]
      ).catch(() => {});

      await query(
        `INSERT INTO audit_logs (company_id, user_id, user_name, action, tone, detail, created_at)
         VALUES (?, ?, ?, 'Onboarding verified', 'green', ?, NOW())`,
        [companyId, session.id, session.name, `${session.name} verified and locked onboarding for ${uRow.name}.`]
      ).catch(() => {});

      return NextResponse.json({
        success: true,
        message: `Onboarding verified and locked for ${uRow.name}. Employee can no longer edit it.`,
        status: 'Verified',
      });
    } else if (action === 'reject') {
      await query(
        `UPDATE employee_onboarding
         SET status = 'Rejected', verified_at = NULL, verified_by = NULL, hr_remarks = ?, updated_at = NOW()
         WHERE user_id = ? AND company_id = ?`,
        [remarks?.trim() || 'Please review and update your onboarding details.', Number(userId), companyId]
      );
      await query(
        `INSERT INTO audit_logs (company_id, user_id, user_name, action, tone, detail, created_at)
         VALUES (?, ?, ?, 'Onboarding changes requested', 'amber', ?, NOW())`,
        [companyId, session.id, session.name, `${session.name} requested onboarding changes for ${uRow.name}.`]
      ).catch(() => {});

      return NextResponse.json({
        success: true,
        message: `Onboarding returned to ${uRow.name} for updates.`,
        status: 'Rejected',
      });
    } else {
      await query(
        `UPDATE employee_onboarding
         SET status = 'Pending', verified_at = NULL, verified_by = NULL, hr_remarks = ?, updated_at = NOW()
         WHERE user_id = ? AND company_id = ?`,
        [remarks?.trim() || null, Number(userId), companyId]
      );
      return NextResponse.json({
        success: true,
        message: `Onboarding unlocked for ${uRow.name}.`,
        status: 'Pending',
      });
    }
  } catch (error: any) {
    console.error('HR onboarding PATCH error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
