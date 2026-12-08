import { NextResponse, connection } from 'next/server';
import * as XLSX from 'xlsx';
import { requireAuth } from '@/lib/auth';
import { query } from '@/lib/db';

function parseEducations(r: any) {
  if (r.educations_json) {
    try {
      const parsed = JSON.parse(r.educations_json);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, 3);
    } catch {}
  }
  if (r.highest_qualification || r.institution_name || r.passing_year) {
    return [
      {
        qualification: r.highest_qualification || '',
        institution: r.institution_name || '',
        passingYear: r.passing_year || '',
        percentage: '',
      },
    ];
  }
  return [];
}

export async function GET(req: Request) {
  await connection();
  try {
    const auth = await requireAuth(req, ['hr', 'admin', 'super']);
    if (auth.errorResponse) return auth.errorResponse;
    const session = auth.user;
    const companyId = session.companyId;

    const { searchParams } = new URL(req.url);
    const targetUserId = searchParams.get('userId');
    const statusFilter = searchParams.get('status') || 'All';

    let sql = `
      SELECT 
        u.id AS user_id,
        u.employee_code,
        u.name AS user_name,
        u.email AS work_email,
        u.phone AS user_phone,
        u.department,
        u.title,
        u.joined_date,
        o.*,
        v.name AS verified_by_name
      FROM users u
      LEFT JOIN employee_onboarding o ON u.id = o.user_id
      LEFT JOIN users v ON o.verified_by = v.id
      WHERE u.company_id = ? AND u.role = 'employee'
    `;
    const params: any[] = [companyId];

    if (targetUserId && targetUserId !== 'all') {
      sql += ' AND u.id = ?';
      params.push(Number(targetUserId));
    }

    if (statusFilter && statusFilter !== 'All') {
      sql += " AND COALESCE(o.status, 'Pending') = ?";
      params.push(statusFilter);
    }

    sql += ' ORDER BY u.id ASC';

    const rows = await query<any[]>(sql, params);

    if (targetUserId && targetUserId !== 'all' && rows.length === 0) {
      return NextResponse.json({ success: false, error: 'Employee not found' }, { status: 404 });
    }

    const fmtDate = (d: any) => (d ? String(d).split('T')[0] : '');
    const workbook = XLSX.utils.book_new();

    if (targetUserId && targetUserId !== 'all' && rows[0]) {
      // Single particular employee structured Excel sheet with Name, ID, and all Onboarding details
      const r = rows[0];
      const empCode = r.employee_code || `EMP-${String(r.user_id).padStart(3, '0')}`;
      const empName = r.full_name || r.user_name || '';
      const edus = parseEducations(r);

      const sheetRows: Array<{ Section: string; Field: string; Value: string }> = [
        { Section: 'Employee Info', Field: 'Employee ID', Value: empCode },
        { Section: 'Employee Info', Field: 'Employee Name', Value: empName },
        { Section: 'Employee Info', Field: 'Work Email', Value: r.work_email || '' },
        { Section: 'Employee Info', Field: 'Department', Value: r.department || '' },
        { Section: 'Employee Info', Field: 'Designation', Value: r.title || '' },
        { Section: 'Employee Info', Field: 'Joining Date', Value: fmtDate(r.joined_date) },
        { Section: 'Employee Info', Field: 'Onboarding Status', Value: r.status || 'Pending' },
        { Section: 'Employee Info', Field: 'Submitted At', Value: fmtDate(r.submitted_at) },
        { Section: 'Employee Info', Field: 'Verified At', Value: fmtDate(r.verified_at) },
        { Section: 'Employee Info', Field: 'Verified By', Value: r.verified_by_name || '' },

        { Section: 'Personal Details', Field: 'Full Name (as per ID)', Value: r.full_name || r.user_name || '' },
        { Section: 'Personal Details', Field: 'Date of Birth', Value: fmtDate(r.date_of_birth) },
        { Section: 'Personal Details', Field: 'Gender', Value: r.gender || '' },
        { Section: 'Personal Details', Field: 'Blood Group', Value: r.blood_group || '' },
        { Section: 'Personal Details', Field: 'Marital Status', Value: r.marital_status || '' },
        { Section: 'Personal Details', Field: 'Nationality', Value: r.nationality || '' },
        { Section: 'Personal Details', Field: 'Personal Email', Value: r.personal_email || '' },
        { Section: 'Personal Details', Field: 'Mobile Phone', Value: r.phone || r.user_phone || '' },
        { Section: 'Personal Details', Field: 'Alternate Phone', Value: r.alternate_phone || '' },

        { Section: 'Family & Emergency', Field: "Father's Name", Value: r.father_name || '' },
        { Section: 'Family & Emergency', Field: "Father's Occupation", Value: r.father_occupation || '' },
        { Section: 'Family & Emergency', Field: "Mother's Name", Value: r.mother_name || '' },
        { Section: 'Family & Emergency', Field: "Mother's Occupation", Value: r.mother_occupation || '' },
        { Section: 'Family & Emergency', Field: 'Emergency Contact Name', Value: r.emergency_contact_name || '' },
        { Section: 'Family & Emergency', Field: 'Emergency Contact Relation', Value: r.emergency_contact_relation || '' },
        { Section: 'Family & Emergency', Field: 'Emergency Contact Phone', Value: r.emergency_contact_phone || '' },

        { Section: 'Current Address', Field: 'Address', Value: r.current_address || '' },
        { Section: 'Current Address', Field: 'City', Value: r.current_city || '' },
        { Section: 'Current Address', Field: 'State', Value: r.current_state || '' },
        { Section: 'Current Address', Field: 'Pincode', Value: r.current_pincode || '' },

        { Section: 'Permanent Address', Field: 'Address', Value: r.permanent_address || '' },
        { Section: 'Permanent Address', Field: 'City', Value: r.permanent_city || '' },
        { Section: 'Permanent Address', Field: 'State', Value: r.permanent_state || '' },
        { Section: 'Permanent Address', Field: 'Pincode', Value: r.permanent_pincode || '' },

        { Section: 'Identity & KYC', Field: 'Aadhaar Number', Value: r.aadhaar_number || '' },
        { Section: 'Identity & KYC', Field: 'PAN Number', Value: r.pan_number || '' },
        { Section: 'Identity & KYC', Field: 'Passport Number', Value: r.passport_number || '' },
        { Section: 'Identity & KYC', Field: 'Additional ID Type', Value: r.id_proof_type || '' },
        { Section: 'Identity & KYC', Field: 'Additional ID Number', Value: r.id_proof_number || '' },

        { Section: 'Bank & Payroll', Field: 'Bank Name', Value: r.bank_name || '' },
        { Section: 'Bank & Payroll', Field: 'Account Holder Name', Value: r.account_holder_name || '' },
        { Section: 'Bank & Payroll', Field: 'Account Number', Value: r.account_number || '' },
        { Section: 'Bank & Payroll', Field: 'IFSC Code', Value: r.ifsc_code || '' },
        { Section: 'Bank & Payroll', Field: 'Bank Branch', Value: r.bank_branch || '' },
        { Section: 'Bank & Payroll', Field: 'UAN Number', Value: r.uan_number || '' },
      ];

      [0, 1, 2].forEach((idx) => {
        const ed = edus[idx];
        const label = `Education ${idx + 1}`;
        if (ed || idx === 0) {
          sheetRows.push(
            { Section: label, Field: 'Qualification / Degree', Value: ed?.qualification || '' },
            { Section: label, Field: 'Institution / University', Value: ed?.institution || '' },
            { Section: label, Field: 'Passing Year', Value: ed?.passingYear || '' },
            { Section: label, Field: 'Percentage / CGPA', Value: ed?.percentage || '' }
          );
        }
      });

      sheetRows.push(
        { Section: 'Previous Employment', Field: 'Previous Employer', Value: r.previous_employer || '' },
        { Section: 'Previous Employment', Field: 'Previous Designation', Value: r.previous_designation || '' },
        { Section: 'Previous Employment', Field: 'Total Experience', Value: r.total_experience || '' },
        { Section: 'HR Notes', Field: 'HR Remarks', Value: r.hr_remarks || '' }
      );

      const worksheet = XLSX.utils.json_to_sheet(sheetRows);
      worksheet['!cols'] = [{ wch: 24 }, { wch: 30 }, { wch: 48 }];
      XLSX.utils.book_append_sheet(workbook, worksheet, empCode.slice(0, 31));
    } else {
      const excelRows = rows.map((r, idx) => {
        const edus = parseEducations(r);
        return {
          'Sr. No.': idx + 1,
          'Employee ID': r.employee_code || `EMP-${String(r.user_id).padStart(3, '0')}`,
          'Employee Name': r.full_name || r.user_name || '',
          'Work Email': r.work_email || '',
          'Department': r.department || '',
          'Designation': r.title || '',
          'Joining Date': fmtDate(r.joined_date),
          'Onboarding Status': r.status || 'Pending',
          'Date of Birth': fmtDate(r.date_of_birth),
          'Gender': r.gender || '',
          'Blood Group': r.blood_group || '',
          'Marital Status': r.marital_status || '',
          'Nationality': r.nationality || '',
          'Personal Email': r.personal_email || '',
          'Mobile Phone': r.phone || r.user_phone || '',
          'Alternate Phone': r.alternate_phone || '',
          "Father's Name": r.father_name || '',
          "Father's Occupation": r.father_occupation || '',
          "Mother's Name": r.mother_name || '',
          "Mother's Occupation": r.mother_occupation || '',
          'Emergency Contact Name': r.emergency_contact_name || '',
          'Emergency Contact Relation': r.emergency_contact_relation || '',
          'Emergency Contact Phone': r.emergency_contact_phone || '',
          'Current Address': r.current_address || '',
          'Current City': r.current_city || '',
          'Current State': r.current_state || '',
          'Current Pincode': r.current_pincode || '',
          'Permanent Address': r.permanent_address || '',
          'Permanent City': r.permanent_city || '',
          'Permanent State': r.permanent_state || '',
          'Permanent Pincode': r.permanent_pincode || '',
          'Aadhaar Number': r.aadhaar_number || '',
          'PAN Number': r.pan_number || '',
          'Passport Number': r.passport_number || '',
          'Additional ID Type': r.id_proof_type || '',
          'Additional ID Number': r.id_proof_number || '',
          'Bank Name': r.bank_name || '',
          'Account Holder Name': r.account_holder_name || '',
          'Account Number': r.account_number || '',
          'IFSC Code': r.ifsc_code || '',
          'Bank Branch': r.bank_branch || '',
          'UAN Number': r.uan_number || '',
          'Education 1': edus[0] ? `${edus[0].qualification} - ${edus[0].institution} (${edus[0].passingYear})` : '',
          'Education 2': edus[1] ? `${edus[1].qualification} - ${edus[1].institution} (${edus[1].passingYear})` : '',
          'Education 3': edus[2] ? `${edus[2].qualification} - ${edus[2].institution} (${edus[2].passingYear})` : '',
          'Previous Employer': r.previous_employer || '',
          'Previous Designation': r.previous_designation || '',
          'Total Experience': r.total_experience || '',
          'Submitted At': fmtDate(r.submitted_at),
          'Verified At': fmtDate(r.verified_at),
          'Verified By': r.verified_by_name || '',
          'HR Remarks': r.hr_remarks || '',
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(excelRows);
      const colWidths = Object.keys(excelRows[0] || {}).map((key) => ({
        wch: Math.max(key.length + 4, 18),
      }));
      worksheet['!cols'] = colWidths;
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Employee Onboarding');
    }

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    const filename =
      targetUserId && targetUserId !== 'all' && rows[0]
        ? `onboarding_${(rows[0].employee_code || rows[0].user_name || 'employee').replace(/[^a-zA-Z0-9_-]/g, '_')}.xlsx`
        : `employee_onboarding_${new Date().toISOString().split('T')[0]}.xlsx`;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error: any) {
    console.error('HR onboarding export error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
