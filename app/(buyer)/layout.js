import AiChatWidget from "@/components/AiChatWidget";
import EnquireNow from "@/components/EnquireNow";

export default function BuyerLayout({ children }) {
  return (
    <>
      {children}
      <AiChatWidget />
      <EnquireNow />
    </>
  );
}
