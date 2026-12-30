import { COURSE_COVERS, type CourseCard } from '../content/courseCatalog';

export function CourseCover({course, variant='portrait'}:{course:CourseCard;variant?:'portrait'|'landscape'}) {
  const color=COURSE_COVERS[course.id];
  return <div className={`course-cover course-cover--${color} course-cover--${variant}`} aria-hidden="true">
    <img alt="" src={`/assets/course-covers/${color}.webp`} width="300" height="600" draggable={false}/>
    <div className="course-cover-lettering"><small>SUMITOMO</small><strong>{course.coverTitle}</strong><span>{course.coverSubtitle}</span></div>
  </div>;
}
