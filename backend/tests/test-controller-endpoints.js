const http = require('http');

async function testEndpoints() {
  // 1. Login as Exam Controller
  const loginData = JSON.stringify({
    identifier: 'controller@learnstudycenter.com',
    password: 'Controller@2026',
  });

  const loginRes = await request('/api/v1/auth/login', 'POST', loginData);
  console.log('Login Response:', loginRes.statusCode, loginRes.body?.success ? 'SUCCESS' : 'FAILED');

  if (!loginRes.body?.success) {
    console.error('Failed to login:', loginRes.body);
    return;
  }

  const token = loginRes.body.data?.token || loginRes.body.data?.accessToken || loginRes.body.data?.tokens?.accessToken;
  const user = loginRes.body.data?.user;
  console.log('Token exists:', !!token);
  console.log('Logged in user role:', user?.role);

  const endpoints = [
    ['GET', '/api/v1/performance/admin'],
    ['GET', '/api/v1/students'],
    ['GET', '/api/v1/courses'],
    ['GET', '/api/v1/materials'],
    ['GET', '/api/v1/questions'],
    ['GET', '/api/v1/exams'],
    ['GET', '/api/v1/results'],
    ['GET', '/api/v1/retakes'],
    ['GET', '/api/v1/deletion-requests?contentType=MATERIAL'],
    ['GET', '/api/v1/deletion-requests?contentType=QUESTION'],
  ];

  for (const [method, path] of endpoints) {
    const res = await request(path, method, null, token);
    const isOk = res.statusCode >= 200 && res.statusCode < 300;
    console.log(`${isOk ? '✅' : '❌'} ${method} ${path} -> Status ${res.statusCode}: ${res.body?.message || (res.body?.success ? 'OK' : 'Error')}`);
    if (!isOk) {
      console.log('   Error body:', res.body);
    }
  }

  // Also test exam monitoring for allocated exams
  const examsRes = await request('/api/v1/exams', 'GET', null, token);
  if (examsRes.body?.data?.length > 0) {
    for (const exam of examsRes.body.data) {
      const monRes = await request(`/api/v1/exams/${exam.id}/monitoring`, 'GET', null, token);
      console.log(`Monitoring for Exam ${exam.id} (${exam.examCode}) -> Status ${monRes.statusCode}: ${monRes.body?.message || (monRes.body?.success ? 'OK' : 'Error')}`);
    }
  } else {
    console.log('No allocated exams found for this controller.');
  }

  // Also test unassigned exam 1 monitoring
  const monRes1 = await request('/api/v1/exams/1/monitoring', 'GET', null, token);
  console.log(`Monitoring for Exam 1 -> Status ${monRes1.statusCode}: ${monRes1.body?.message || 'OK'}`);
}

function request(path, method, data, token) {
  return new Promise((resolve) => {
    const options = {
      hostname: 'localhost',
      port: 5000,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    };

    if (data) {
      options.headers['Content-Length'] = Buffer.byteLength(data);
    }

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        try {
          resolve({ statusCode: res.statusCode, body: JSON.parse(body) });
        } catch (e) {
          resolve({ statusCode: res.statusCode, body });
        }
      });
    });

    req.on('error', (err) => {
      resolve({ statusCode: 0, body: err.message });
    });

    if (data) {
      req.write(data);
    }
    req.end();
  });
}

testEndpoints();
