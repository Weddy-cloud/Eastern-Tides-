import type { CreateCoursePayload } from "../types/course";

export const EMPTY_COURSE: CreateCoursePayload = {
  code: "",
  title: "",
  description: "",
  department: "",
  level: 100,
  semester: "First",
};
