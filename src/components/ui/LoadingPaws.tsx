export default function LoadingPaws({ message }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12">
      <div className="flex gap-2 text-2xl">
        <span className="paw-1">🐾</span>
        <span className="paw-2">🐾</span>
        <span className="paw-3">🐾</span>
      </div>
      {message && (
        <p className="text-bear-500 font-medium text-sm">{message}</p>
      )}
    </div>
  );
}
