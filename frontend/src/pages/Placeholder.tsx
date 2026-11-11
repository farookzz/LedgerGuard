export default function Placeholder({ title }: { title: string }) {
  return (
    <div>
      <h1 style={{ color: "#0f2a4a" }}>{title}</h1>
      <p style={{ color: "#6b7280", marginTop: 8 }}>This page is coming soon.</p>
    </div>
  );
}