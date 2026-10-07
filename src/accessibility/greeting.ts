export function greeting(name?: string | null, hour = new Date().getHours()) {
  const salutation = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const first = name?.trim().split(/\s+/)[0];
  return salutation + (first ? ', ' + first : '');
}
