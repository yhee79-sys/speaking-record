// DB 행 타입(필요한 열만). 스키마: supabase/schema.sql

export type Grade = 5 | 6;

export type ClassRow = {
  id: string;
  code: string; // "5-1"
  grade: Grade;
  sort_order: number;
};

export type StudentRow = {
  id: string;
  class_id: string;
  student_no: number;
  created_at: string;
};

export type UnitRow = {
  id: string;
  grade: Grade;
  title: string;
  sort_order: number;
};

export type TaskRow = {
  id: string;
  grade: Grade;
  unit_id: string | null;
  title: string;
};

// 코드 카드 한 장(평문 코드는 발급 직후 화면에만 존재하고 DB에는 해시만 저장)
export type CodeCard = {
  classCode: string;
  studentNo: number;
  code: string;
};
