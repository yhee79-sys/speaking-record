// 학생 화면에 내려주는 값만 모은 타입(내부 id 중 화면에 꼭 필요한 대화 세트 id만 포함)
export type StudentInfo = {
  classCode: string;
  studentNo: number;
  kind: "practice" | "assessment";
  unitTitle: string;
  remainingSeconds: number;
};

export type PracticeDialogue = {
  id: string;
  icon: string;
  questionEn: string;
  questionKo: string;
  modelAnswer: string; // 힌트 4단계·첫 단어 힌트용(첫 번째 예시 대답)
  answerFrame: string;
  stressedWords: string[];
  chunkedAnswer: string;
};

export type AnswerWord = { text: string; matched: boolean };

export type TurnResult = {
  passed: boolean;
  isNovel: boolean;
  transcript: string;
  answerWords: AnswerWord[];
};
