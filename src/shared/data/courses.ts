export interface CourseLesson {
  id: string
  label: string
}

export interface Course {
  id: string
  label: string
  lessons: CourseLesson[]
}

function createLessons(
  start: number,
  end: number
): CourseLesson[] {
  return Array.from(
    { length: end - start + 1 },
    (_, index) => ({
      id: `Lesson ${start + index}`,
      label: `Lesson ${start + index}`
    })
  )
}

export const COURSES: Course[] = [
  {
    id: 'Japanese I',
    label: 'Japanese I',
    lessons: createLessons(1, 5)
  },
  {
    id: 'Japanese II',
    label: 'Japanese II',
    lessons: createLessons(6, 10)
  },
  {
    id: 'Japanese III',
    label: 'Japanese III',
    lessons: createLessons(11, 15)
  },
  {
    id: 'Japanese IV',
    label: 'Japanese IV',
    lessons: createLessons(16, 20)
  },
  {
    id: 'Japanese V',
    label: 'Japanese V',
    lessons: createLessons(21, 23)
  },
  {
    id: 'Japanese VI',
    label: 'Japanese VI',
    lessons: []
  }
]

export function isValidCourseLesson(
  courseId: string,
  lessonId: string
): boolean {
  return COURSES.some(
    course =>
      course.id === courseId &&
      course.lessons.some(
        lesson => lesson.id === lessonId
      )
  )
}