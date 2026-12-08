const express = require('express');
const router = express.Router();
const db = require('../config/database');

const EMPLOYEE_COLUMNS = `
  id, employee_id, full_name, email, department, position, sex,
  employee_type, employment_type,
  vacation_leave_balance, sick_leave_balance,
  special_privilege_leave_balance, forced_leave_balance,
  total_leave_credits, total_leave_availed, salary_grade, monthly_salary, role
`;

// GET ALL EMPLOYEES
// HR and OVCAF see all employees (faculty + staff).
// OVCAA sees faculty only — the page calls /all?type=teaching.
router.get('/all', async (req, res) => {
  try {
    const { type } = req.query; // 'teaching' | 'non-teaching' | undefined
    const params = [];
    let where = `WHERE role = 'employee'`;
    if (type === 'teaching' || type === 'non-teaching') {
      params.push(type);
      where += ` AND employee_type = $1`;
    }

    const [employees] = await db.query(
      `SELECT ${EMPLOYEE_COLUMNS} FROM users ${where} ORDER BY full_name ASC`,
      params
    );

    console.log('✅ Found', employees.length, 'employees', type ? `(${type})` : '');
    res.json({ success: true, employees, count: employees.length });
  } catch (error) {
    console.error('❌ Error fetching employees:', error);
    res.status(500).json({ success: false, message: 'Error fetching employees: ' + error.message });
  }
});

// GET SINGLE EMPLOYEE DETAILS
router.get('/:employee_id', async (req, res) => {
  try {
    const { employee_id } = req.params;
    const [employees] = await db.query(
      `SELECT ${EMPLOYEE_COLUMNS} FROM users WHERE employee_id = $1`,
      [employee_id]
    );
    if (employees.length === 0) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }
    res.json({ success: true, employee: employees[0] });
  } catch (error) {
    console.error('❌ Error fetching employee:', error);
    res.status(500).json({ success: false, message: 'Error fetching employee: ' + error.message });
  }
});

module.exports = router;