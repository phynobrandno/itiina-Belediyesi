
import { Leaf } from "lucide-react";

import "./SupervisorLayout.css";

function SupervisorFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="supervisor-footer">
      <div className="supervisor-footer-brand">
        <Leaf size={17} />
        <strong>ITina Belediyesi</strong>
      </div>

      <p>
        © {currentYear} ITina Belediyesi. All rights reserved.
      </p>

      <span className="supervisor-footer-tagline">
        Work smarter. Grow together.
      </span>
    </footer>
  );
}

export default SupervisorFooter;
