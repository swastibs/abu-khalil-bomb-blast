export function AppIcon({ size }: { size: number }) {
  return (
    <div
      style={{
        alignItems: "center",
        backgroundColor: "#287b59",
        display: "flex",
        height: size,
        justifyContent: "center",
        width: size,
      }}
    >
      <svg
        width={Math.round(size * 0.64)}
        height={Math.round(size * 0.64)}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="m13 33 12 12 27-29"
          stroke="#f4fbf6"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="7"
        />
      </svg>
    </div>
  );
}
