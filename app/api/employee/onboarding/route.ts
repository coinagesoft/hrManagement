import { NextResponse, connection } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { rowToOnboardingData, saveOnboardingFileToPublic } from '@/lib/onboarding';

export async function GET(req: Request) {
  await connection();
  try {
    const session = await getSessionUser(req);
    if (!session?.id || !session?.companyId) {
      return NextResponse.json(
        { error: 'Unauthorized', code: 'UNAUTHORIZED' },
        { status: 401 }
      );
    }

    const [userRow] = await query<any[]>(
      'SELECT id, name, email, phone, employee_code, department, title, joined_date FROM users WHERE id = ? LIMIT 1',
      [session.id]
    );

    const [onbRow] = await query<any[]>(
      `SELECT o.*, v.name AS verified_by_name
       FROM employee_onboarding o
       LEFT JOIN users v ON o.verified_by = v.id
       WHERE o.user_id = ? LIMIT 1`,
      [session.id]
    );

    const onboarding = rowToOnboardingData(onbRow, {
      name: userRow?.name || session.name,
      email: userRow?.email || session.email,
      phone: userRow?.phone || '',
    });

    return NextResponse.json({
      success: true,
      employee: {
        id: userRow?.id || session.id,
        name: userRow?.name || session.name,
        email: userRow?.email || session.email,
        code: userRow?.employee_code || `EMP-${String(session.id).padStart(3, '0')}`,
        dept: userRow?.department || 'General',
        title: userRow?.title || 'Team Member',
        joined: userRow?.joined_date ? String(userRow.joined_date).split('T')[0] : '',
      },
      onboarding,
    });
  } catch (error: any) {
    console.error('Employee onboarding GET error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  await connection();
  try {
    const session = await getSessionUser(req);
    if (!session?.id || !session?.companyId) {
      return NextResponse.json(
        { error: 'Unauthorized', code: 'UNAUTHORIZED' },
        { status: 401 }
      );
    }

    const userId = session.id;
    const companyId = session.companyId;

    // Check if already verified and locked
    const [existing] = await query<any[]>(
      'SELECT id, status FROM employee_onboarding WHERE user_id = ? LIMIT 1',
      [userId]
    );

    if (existing?.status === 'Verified') {
      return NextResponse.json(
        {
          success: false,
          error: 'Your onboarding details have been verified and locked by HR. You can no longer edit them. Contact HR if any updates are needed.',
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = body.action === 'submit' ? 'submit' : 'draft';
    const data = body.data || body;

    if (action === 'submit') {
      if (!data.fullName?.trim() || !data.fatherName?.trim() || !data.motherName?.trim()) {
        return NextResponse.json(
          { success: false, error: 'Full name, Father name, and Mother name are required to submit onboarding.' },
          { status: 400 }
        );
      }
      if (!data.currentAddress?.trim() || !data.permanentAddress?.trim()) {
        return NextResponse.json(
          { success: false, error: 'Both Current and Permanent addresses are required.' },
          { status: 400 }
        );
      }
      if (!data.declarationAccepted) {
        return NextResponse.json(
          { success: false, error: 'Please accept the declaration before submitting your onboarding form.' },
          { status: 400 }
        );
      }
    }

    const photoUrl = saveOnboardingFileToPublic(`u${userId}_photo`, data.photoUrl);
    const aadhaarDocUrl = saveOnboardingFileToPublic(`u${userId}_aadhaar`, data.aadhaarDocUrl);
    const panDocUrl = saveOnboardingFileToPublic(`u${userId}_pan`, data.panDocUrl);
    const idProofDocUrl = saveOnboardingFileToPublic(`u${userId}_idproof`, data.idProofDocUrl);
    const cancelledChequeUrl = saveOnboardingFileToPublic(`u${userId}_cheque`, data.cancelledChequeUrl);
    const experienceDocUrl = saveOnboardingFileToPublic(`u${userId}_exp`, data.experienceDocUrl);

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
      docUrl: saveOnboardingFileToPublic(`u${userId}_edu_${idx + 1}`, ed?.docUrl) || '',
    }));

    const primaryEdu = educations[0] || { qualification: '', institution: '', passingYear: '', docUrl: '' };
    const educationDocUrl = primaryEdu.docUrl || saveOnboardingFileToPublic(`u${userId}_edu`, data.educationDocUrl);

    const newStatus = action === 'submit' ? 'Submitted' : (existing?.status === 'Submitted' ? 'Submitted' : 'Pending');

    const params = [
      companyId,
      userId,
      newStatus,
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
        company_id, user_id, status, submitted_at,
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
        ?, ?, ?, ${action === 'submit' ? 'NOW()' : 'NULL'},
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
        status = VALUES(status),
        submitted_at = ${action === 'submit' ? 'NOW()' : 'submitted_at'},
        hr_remarks = ${action === 'submit' ? 'NULL' : 'hr_remarks'},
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

    if (photoUrl) {
      await query(
        `UPDATE users SET
          avatar_url = COALESCE(NULLIF(?, ''), avatar_url)
         WHERE id = ?`,
        [photoUrl || '', userId]
      ).catch(() => {});
    }

    if (action === 'submit') {
      await query(
        `INSERT INTO audit_logs (company_id, user_id, user_name, action, tone, detail, created_at)
         VALUES (?, ?, ?, 'Onboarding submitted', 'blue', ?, NOW())`,
        [companyId, userId, session.name, `${session.name} submitted their onboarding form for HR verification.`]
      ).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      message: action === 'submit'
        ? 'Onboarding form submitted successfully for HR verification!'
        : 'Onboarding draft saved.',
      status: newStatus,
    });
  } catch (error: any) {
    console.error('Employee onboarding POST error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
