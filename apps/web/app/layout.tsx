import { PRODUCT_NAME } from "./brand";
import "@fontsource-variable/inter";
import "./style.css";
import "./workspace.css";
export const metadata = { title: PRODUCT_NAME, applicationName: PRODUCT_NAME };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
