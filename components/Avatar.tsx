/** A round profile photo, or the first letter of the name. */
export function Avatar({ username, name, v, size = 40 }: { username: string; name: string; v?: number | null; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (!v) {
    return (
      <span className="avatar avatar-initial" style={style} aria-hidden="true">
        {name.charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="avatar" style={style} src={`/api/avatar/${encodeURIComponent(username)}?v=${v}`} alt="" />
  );
}
