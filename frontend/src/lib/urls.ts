export const lessonUrl = (courseId: string, materialId: string, sectionId?: string) =>
  `/courses/${courseId}/lessons/${materialId}${sectionId ? `#section-${sectionId}` : ""}`;
