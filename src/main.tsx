import { render } from "preact";
import { LocationProvider, Router, Route, lazy } from "preact-iso";
import "./style.css";
const Host = lazy(() => import("./host/Host"));
const Remote = lazy(() => import("./remote/Remote"));

render(
  <LocationProvider>
    <Router>
      <Route path="/remote/:id" component={Remote} />
      <Route default component={Host} />
    </Router>
  </LocationProvider>,
  document.getElementById("app")!,
);
