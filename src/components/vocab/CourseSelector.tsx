
import { Check } from 'lucide-react'
import { COURSES } from '../../data/courses'


// ========================================
// Types and configuration
// ========================================

export interface CourseSelection {
  course: string
  lessons: string[]
}

interface CourseSelectorProps {
  value: CourseSelection
  onChange: (value: CourseSelection) => void
  mode?: 'filter' | 'form'
}


// ========================================
// Course Selector component
// ========================================

function CourseSelector({
  value,
  onChange,
  mode = 'filter'
}: CourseSelectorProps) {

  const isFilter = mode === 'filter'

  // Retrieve the selected course.
  const selectedCourse = COURSES.find(
    course => course.id === value.course
  )

  // Retrieve lessons belonging to the course.
  const availableLessons =
    selectedCourse?.lessons ?? []

  // Determine whether every lesson is selected.
  const allLessonsSelected =
    availableLessons.length > 0 &&
    availableLessons.every(lesson =>
      value.lessons.includes(lesson.id)
    )


  // ========================================
  // Selection handlers
  // ========================================

  // Select a course and reset lesson selections.
  function selectCourse(course: string) {
    if (course === value.course) {
      return
    }

    onChange({
      course,
      lessons: []
    })
  }

  // Select or deselect an individual lesson.
  function selectLesson(lesson: string) {

    // Form mode: only one lesson can be selected.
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

  // Toggle all available lessons.
  function selectAllLessons() {
    onChange({
      ...value,
      lessons: allLessonsSelected
        ? []
        : availableLessons.map(
            lesson => lesson.id
          )
    })
  }


  // ========================================
  // Render course selector
  // ========================================

  return (
    <div className="course-selector">

      {/* ========================================
          Course selection
          ======================================== */}

      <div className="course-selector-group">

        <span className="course-selector-label">
          Course
        </span>

        <div className="course-bubbles">

          {/* All courses — filter mode only */}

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


          {/* Individual courses */}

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


      {/* ========================================
          Lesson selection
          ======================================== */}

      {selectedCourse && (

        <div className="course-selector-group">

          <span className="course-selector-label">
            Lessons
          </span>

          {availableLessons.length > 0 ? (

            <>

              <div className="course-bubbles">

                {/* All lessons — filter mode only */}

                {isFilter && (
                  <button
                    type="button"
                    className={`course-bubble ${
                      allLessonsSelected
                        ? 'active'
                        : ''
                    }`}
                    aria-pressed={allLessonsSelected}
                    onClick={selectAllLessons}
                  >

                    {allLessonsSelected && (
                      <Check
                        size={13}
                        strokeWidth={2}
                      />
                    )}

                    All lessons

                  </button>
                )}


                {/* Individual lessons */}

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


              {/* Lesson selection summary */}

              {isFilter && (
                <span className="lesson-selection-hint">

                  {value.lessons.length === 0
                    ? 'No lessons selected'
                    : `${value.lessons.length} of ${
                        availableLessons.length
                      } lessons selected`}

                </span>
              )}

            </>

          ) : (

            /* Course has no configured lessons */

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
