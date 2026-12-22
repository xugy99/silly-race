// Precipitation is a driver choice; the course determines its form.
export function courseWeather(course, weather) {
  if (weather !== 'rain' && weather !== 'snow') return 'clear';
  return course.snow ? 'snow' : 'rain';
}
