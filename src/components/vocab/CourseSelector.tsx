
import { Check } from 'lucide-react'
import { COURSES } from '../../data/courses'

export interface CourseSelection {
  course: string
  lessons: string[]
}

interface CourseSelectorProps {
  value: CourseSelection
  onChange: (value: CourseSelection) => void
  mode?: 'filter' | 'form'
}

function CourseSelector({
  value,
  onChange,
  mode = 'filter'
}: CourseSelectorProps) {
  const isFilter = mode === 'filter'

  const selectedCourse = COURSES.find(
    course => course.id === value.course
  )

  const availableLessons =
    selectedCourse?.lessons ?? []

  function selectCourse(course: string) {
    if (course === value.course) {
      return
    }

    onChange({
      course,
      lessons: []
    })
  }

  function selectLesson(lesson: string) {
    // Form mode: only one lesson.
    if (!isFilter) {
      onChange({
        ...value,
        lessons: [lesson]
      })

      return
    }

    // Filter mode: toggle individual lessons.
    const updatedLessons =
      value.lessons.includes(lesson)
        ? value.lessons.filter(
            selected => selected !== lesson
          )
        : [...value.lessons, lesson]

    onChange({
      ...value,
      lessons: updatedLessons
    })
  }

  function selectAllLessons() {
    onChange({
      ...value,
      lessons: []
    })
  }

  return (
    <div className="course-selector">

      {/* Course selection */}

      <div className="course-selector-group">
        <span className="course-selector-label">
          Course
        </span>

        <div className="course-bubbles">
          {isFilter && (
            <button
              type="button"
              className={`course-bubble ${
                !value.course ? 'active' : ''
              }`}
              aria-pressed={!value.course}
              onClick={() => selectCourse('')}
            >
              All courses
            </button>
          )}

          {COURSES.map(course => (
            <button
              type="button"
              key={course.id}
              className={`course-bubble ${
                value.course === course.id
                  ? 'active'
                  : ''
              }`}
              aria-pressed={
                value.course === course.id
              }
              onClick={() =>
                selectCourse(course.id)
              }
            >
              {course.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lesson selection */}

      {selectedCourse && (
        <div className="course-selector-group">
          <span className="course-selector-label">
            Lessons
          </span>

          {availableLessons.length > 0 ? (
            <>
              <div className="course-bubbles">

                {isFilter && (
                  <button
                    type="button"
                    className={`course-bubble ${
                      value.lessons.length === 0
                        ? 'active'
                        : ''
                    }`}
                    aria-pressed={
                      value.lessons.length === 0
                    }
                    onClick={selectAllLessons}
                  >
                    All lessons
                  </button>
                )}

                {availableLessons.map(lesson => {
                  const isSelected =
                    value.lessons.includes(
                      lesson.id
                    )

                  return (
                    <button
                      type="button"
                      key={lesson.id}
                      className={`course-bubble ${
                        isSelected ? 'active' : ''
                      }`}
                      aria-pressed={isSelected}
                      onClick={() =>
                        selectLesson(lesson.id)
                      }
                    >
                      {isSelected && isFilter && (
                        <Check
                          size={13}
                          strokeWidth={2}
                        />
                      )}

                      {lesson.label}
                    </button>
                  )
                })}
              </div>

              {isFilter && (
                <span className="lesson-selection-hint">
                  {value.lessons.length === 0
                    ? 'Showing all lessons'
                    : `${value.lessons.length} ${
                        value.lessons.length === 1
                          ? 'lesson'
                          : 'lessons'
                      } selected`}
                </span>
              )}
            </>
          ) : (
            <span className="lesson-selection-hint">
              Lessons have not been configured
              for this course.
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export default CourseSelector
