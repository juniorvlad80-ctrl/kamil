const crypto = require('crypto');

const captchaStore = new Map();

const CAPTCHA_EXPIRY = 5 * 60 * 1000;

const generateMathProblem = () => {
  const operators = ['+', '-', '*'];
  const operator = operators[Math.floor(Math.random() * operators.length)];
  let a, b, answer;

  switch (operator) {
  case '+':
    a = Math.floor(Math.random() * 50) + 1;
    b = Math.floor(Math.random() * 50) + 1;
    answer = a + b;
    break;
  case '-':
    a = Math.floor(Math.random() * 50) + 10;
    b = Math.floor(Math.random() * a) + 1;
    answer = a - b;
    break;
  case '*':
    a = Math.floor(Math.random() * 10) + 1;
    b = Math.floor(Math.random() * 10) + 1;
    answer = a * b;
    break;
  }

  return {
    question: `${a} ${operator} ${b} = ?`,
    answer: answer.toString()
  };
};

const generateCaptcha = () => {
  const id = crypto.randomUUID();
  const { question, answer } = generateMathProblem();

  captchaStore.set(id, {
    answer,
    createdAt: Date.now()
  });

  setTimeout(() => {
    captchaStore.delete(id);
  }, CAPTCHA_EXPIRY);

  return {
    id,
    question
  };
};

const verifyCaptcha = (id, userAnswer) => {
  const captcha = captchaStore.get(id);

  if (!captcha) {
    return { valid: false, error: 'Captcha expired or invalid' };
  }

  if (Date.now() - captcha.createdAt > CAPTCHA_EXPIRY) {
    captchaStore.delete(id);
    return { valid: false, error: 'Captcha expired' };
  }

  const isValid = captcha.answer === userAnswer;

  if (isValid) {
    captchaStore.delete(id);
  }

  return { valid: isValid, error: isValid ? null : 'Incorrect answer' };
};

module.exports = {
  generateCaptcha,
  verifyCaptcha
};
