<?php
if (!headers_sent()) {
  http_response_code(500);
  header('Content-Type: text/html; charset=UTF-8');
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <title>500 — Temporary Server Error | LSC ExamHub</title>
  <link rel="icon" href="/logo/logo.png" />
  <style>
    * { box-sizing: border-box; font-family: Inter, Arial, Helvetica, sans-serif; }
    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #f8fafc; color: #0f172a; padding: 24px; }
    .card { max-width: 520px; width: 100%; background: #ffffff; border: 1px solid #fecaca; border-radius: 16px; padding: 36px 28px; text-align: center; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.06); }
    .code { display: inline-block; padding: 6px 14px; border-radius: 999px; background: #fef2f2; color: #b91c1c; font-weight: 800; font-size: 13px; letter-spacing: 0.6px; }
    h1 { font-size: 26px; margin: 14px 0 8px; color: #0f172a; }
    p { font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 20px; }
    .support { font-size: 12px; color: #64748b; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; margin-bottom: 22px; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; }
    .btn { display: inline-block; padding: 10px 18px; border-radius: 10px; text-decoration: none; font-size: 13px; font-weight: 700; }
    .btn-primary { background: #065f46; color: #ffffff; }
    .btn-outline { background: #ffffff; color: #334155; border: 1px solid #cbd5e1; }
  </style>
</head>
<body>
  <main class="card">
    <span class="code">ERROR 500</span>
    <h1>Temporary Service Interruption</h1>
    <p>
      An unexpected internal server issue occurred while processing your request. Please refresh and try again shortly.
    </p>
    <div class="support">
      Need urgent assistance during an examination? Contact Learn Study Center at
      <strong>support@learnstudycenter.com</strong> or <strong>+91 98765 43210</strong>.
    </div>
    <div class="actions">
      <a href="/" class="btn btn-primary">Return Home</a>
      <a href="/contact" class="btn btn-outline">Contact Support</a>
    </div>
  </main>
</body>
</html>
