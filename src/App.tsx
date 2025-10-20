import Wheel from "./components/Wheel";

export default function App() {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        height: "100vh",
        width: "100vw",
        backgroundColor: "#111",
        paddingTop: "80px",
        boxSizing: "border-box",
      }}
    >
      <Wheel />
    </div>
  );
}