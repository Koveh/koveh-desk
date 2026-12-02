import { useEffect } from "react";
import Head from "next/head";
import "../styles/globals.css";

if (typeof document !== "undefined") {
  document.documentElement.classList.add("dark");
}

function MyApp({ Component, pageProps }) {
  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);
  return (
    <>
      <Head>
        <title>Koveh Desk</title>
      </Head>
      <Component {...pageProps} />
    </>
  );
}

export default MyApp;
