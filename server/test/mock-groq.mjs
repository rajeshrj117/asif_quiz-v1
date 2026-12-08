// Minimal OpenAI-compatible mock so the AI path can be tested offline.
import http from 'node:http';
export function startMockGroq(port = 4010, { failIds = [] } = {}) {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      const payload = JSON.parse(body);
      const user = JSON.parse(payload.messages[1].content);
      let content;
      if (user.questions) {
        content = JSON.stringify({ questions: user.questions.filter((q) => !failIds.includes(q.question_fr)).map((q) => ({
          id: q.id, options_fr: ['Bonne', 'Fausse 1', 'Fausse 2', 'Fausse 3'], answer: 0, question_en: 'EN: ' + q.question_fr,
          options_en: ['Right', 'Wrong 1', 'Wrong 2', 'Wrong 3'], explanation_fr: 'Parce que.', explanation_en: 'Because.',
        })) });
      } else content = JSON.stringify({ feedback: 'Good effort. Review the republic symbols.' });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
  });
  return new Promise((r) => server.listen(port, () => r(server)));
}
