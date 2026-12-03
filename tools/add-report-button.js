// Usage: node tools/add-report-button.js <quiz.html> [email]
// Adds a "📧 Send my report to Papa" button to the finished-quiz screen of an UNLOCKED quiz page
// (run it before tools/lock.js). The button opens the child's email app with the score and the
// questions they got wrong, addressed to Papa. Default address: elijahzm92@gmail.com.
const fs = require('fs');
const [file, email = 'elijahzm92@gmail.com'] = process.argv.slice(2);
if (!file) { console.error('usage: add-report-button.js quiz.html [email]'); process.exit(1); }
let p = fs.readFileSync(file, 'utf8');
if (p.includes('function mailReport(')) { console.log('already has the report button:', file); process.exit(0); }

const fn = `function mailReport(c, misses){
  const who = (document.title || "Bible Quiz").replace(/'s Bible Quiz.*/, "");
  const head = (document.getElementById("day") || {}).textContent || "";
  const subject = who + "'s Bible Quiz – " + QUIZ.topic + ": " + c + "/" + total;
  let body = "Hi Papa,\\n\\n" + (head ? head + "\\n" : "") + QUIZ.topic + "\\nScore: " + c + " out of " + total + " stars\\n";
  if (misses.length) {
    body += "\\nI got these wrong:\\n";
    let shown = 0;
    for (const x of misses) {
      const picked = x.a == null ? "(no answer)" : x.it.opts[x.a].t;
      const line = "\\n- " + x.it.q.replace(/<[^>]+>/g, "") + "\\n  I said: " + picked + "\\n  Right answer: " + x.it.opts.find(o => o.right).t + " (" + x.it.ref + ")\\n";
      if (body.length + line.length > 1700) break;
      body += line; shown++;
    }
    if (shown < misses.length) body += "\\n…and " + (misses.length - shown) + " more.\\n";
  } else body += "\\nI got every one right! 🎉\\n";
  body += "\\nLove,\\n" + who;
  location.href = "mailto:${email}?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
}
function renderDone(`;

const steps = [
  ['function renderDone(', fn],
  ['<div class="row"><button class="btn" id="again">', '<div class="row"><button class="btn" id="mail">📧 Send my report to Papa</button> <button class="btn" id="again">'],
  ['  document.getElementById("again").addEventListener(', '  document.getElementById("mail").addEventListener("click", () => mailReport(c, misses));\n  document.getElementById("again").addEventListener('],
];
for (const [a, b] of steps) {
  const n = p.split(a).length - 1;
  if (n !== 1) { console.error(`expected 1 match for ${a.slice(0, 40)}…, found ${n}`); process.exit(1); }
  p = p.replace(a, () => b);
}
fs.writeFileSync(file, p);
console.log('added report button:', file);
