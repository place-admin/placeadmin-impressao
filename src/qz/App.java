// Modificado pelo PlaceAdmin em 16/12/2026 (programa PlaceAdmin Impressão): ver PLACEADMIN.md e os comentários "PlaceAdmin".
package qz;


import org.apache.logging.log4j.Level;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;
import org.apache.logging.log4j.core.Filter;
import org.apache.logging.log4j.core.appender.RollingFileAppender;
import org.apache.logging.log4j.core.appender.rolling.DefaultRolloverStrategy;
import org.apache.logging.log4j.core.appender.rolling.SizeBasedTriggeringPolicy;
import org.apache.logging.log4j.core.filter.ThresholdFilter;
import org.apache.logging.log4j.core.layout.PatternLayout;
import qz.build.provision.params.Os;
import qz.build.provision.params.Phase;
import qz.common.Constants;
import qz.common.PropertyHelper;
import qz.installer.Installer;
import qz.installer.certificate.CertificateManager;
import qz.installer.certificate.ExpiryTask;
import qz.installer.certificate.KeyPairWrapper;
import qz.installer.certificate.NativeCertificateInstaller;
import qz.installer.provision.ProvisionInstaller;
import qz.utils.*;
import qz.utils.linux.LinuxUtilities;
import qz.ws.PrintSocketServer;
import qz.ws.SingleInstanceChecker;
import qz.ws.substitutions.Substitutions;

import java.awt.*;
import java.io.File;
import java.security.cert.X509Certificate;
import java.util.Properties;

public class App {
    private static final Logger log = LogManager.getLogger(App.class);
    private static Properties trayProperties = null;

    private static PropertyHelper userPrefs = null;
    private static boolean headless = false;

    public static void main(String ... args) {
        ArgParser parser = new ArgParser(args);
        LibUtilities.getInstance().bind();
        if(parser.intercept()) {
            FileUtilities.cleanup();
            System.exit(parser.getExitCode());
        }
        SingleInstanceChecker.stealWebsocket = parser.hasFlag(ArgValue.STEAL);
        setupFileLogging();
        setEnvironment();
        log.info(Constants.ABOUT_TITLE + " version: {}", Constants.VERSION);
        log.info(Constants.ABOUT_TITLE + " vendor: {}", Constants.ABOUT_COMPANY);
        log.info("Java version: {}", Constants.JAVA_VERSION.toString());
        log.info("Java vendor: {}", Constants.JAVA_VENDOR);
        Substitutions.setEnabled(PrefsSearch.getBoolean(ArgValue.SECURITY_SUBSTITUTIONS_ENABLE));
        Substitutions.setStrict(PrefsSearch.getBoolean(ArgValue.SECURITY_SUBSTITUTIONS_STRICT));

        // PlaceAdmin: sem TLS local. O original gera uma autoridade certificadora e a instala nos certificados do usuário
        // do Windows a cada abertura (certGen), e mexe nas configurações de Internet do usuário (addUserSettings). Aqui
        // nada disso: a página conecta por ws:// em 127.0.0.1 e as preferências vêm do qz-tray.properties ao lado do
        // programa (opcional; os padrões do PlaceAdmin estão no código, em ArgValue e Constants).
        CertificateManager certManager = null;
        trayProperties = loadAppProperties();

        // Init user preferences
        userPrefs = new PropertyHelper(FileUtilities.USER_DIR + File.separator + Constants.PREFS_FILE + ".properties");
        userPrefs.remove(ArgValue.SECURITY_FILE_STRICT.getMatch()); // per https://github.com/qzind/tray/issues/1337

        // Headless if turned on by user or unsupported by environment
        headless = parser.isHeadless() ||
                PrefsSearch.getBoolean(ArgValue.HEADLESS, userPrefs, trayProperties) ||
                GraphicsEnvironment.isHeadless();

        // Load overridable preferences set in qz-tray.properties file
        NetworkUtilities.setPreferences(trayProperties);
        SingleInstanceChecker.setPreferences(trayProperties);

        // PlaceAdmin: sem instalação de certificado no Linux e sem os passos de provisionamento na abertura (o programa
        // só imprime; nada roda a partir de arquivos da pasta de instalação).

        try {
            log.info("Starting {} {}", Constants.ABOUT_TITLE, Constants.VERSION);
            // Start the WebSocket
            PrintSocketServer.runServer(certManager);
        }
        catch(Exception e) {
            log.error("Could not start tray manager", e);
        }
        FileUtilities.cleanup();
        log.warn("The web socket server is no longer running");
    }

    public static Properties getTrayProperties() {
        return trayProperties;
    }

    /** PlaceAdmin: o qz-tray.properties ao lado do programa (só leitura), sem keystore. */
    private static Properties loadAppProperties() {
        Properties props = new Properties();
        java.nio.file.Path parent = SystemUtilities.getJarParentPath();
        if (parent == null) return props;
        java.nio.file.Path file = parent.resolve(Constants.PROPS_FILE + ".properties");
        if (java.nio.file.Files.exists(file)) {
            try (java.io.InputStream in = java.nio.file.Files.newInputStream(file)) {
                props.load(in);
                log.info("Found {}", file);
            } catch(Exception e) {
                log.warn("Could not read {}", file, e);
            }
        }
        return props;
    }

    private static void setupFileLogging() {
        //disable jetty logging
        System.setProperty("org.eclipse.jetty.util.log.class", "org.eclipse.jetty.util.log.StdErrLog");
        System.setProperty("org.eclipse.jetty.LEVEL", "OFF");

        if(PrefsSearch.getBoolean(ArgValue.LOG_DISABLE)) {
            return;
        }

        int logSize = PrefsSearch.getInt(ArgValue.LOG_SIZE);
        int logRotate = PrefsSearch.getInt(ArgValue.LOG_ROTATE);
        Installer.getInstance().cleanupLegacyLogs(Math.max(logRotate, 5));
        RollingFileAppender fileAppender = RollingFileAppender.newBuilder()
                .setName("log-file")
                .withAppend(true)
                .setLayout(PatternLayout.newBuilder().withPattern("%d{ISO8601} [%p] %m%n").build())
                .setFilter(ThresholdFilter.createFilter(Level.DEBUG, Filter.Result.ACCEPT, Filter.Result.DENY))
                .withFileName(FileUtilities.USER_DIR + File.separator + Constants.LOG_FILE + ".log")
                .withFilePattern(FileUtilities.USER_DIR + File.separator + Constants.LOG_FILE + ".%i.log")
                .withStrategy(DefaultRolloverStrategy.newBuilder()
                                      .withMax(String.valueOf(logRotate))
                                      .withFileIndex("min")
                                      .build())
                .withPolicy(SizeBasedTriggeringPolicy.createPolicy(String.valueOf(logSize)))
                .withImmediateFlush(true)
                .build();
        fileAppender.start();

        LoggerUtilities.getRootLogger().addAppender(fileAppender);
    }

    public static PropertyHelper getUserPrefs() {
        return userPrefs;
    }

    public static boolean isHeadless() {
        return headless;
    }

    /**
     * Sets headless to false as a reactive measure (such as the System Tray failing to attach).
     * This is marked as @Deprecated because this should be controlled entire in App.java
     * Furthermore, there are better fallback techniques to handle this behavior (see #1044) for
     * when the System Tray is unavailable.
     */
    @Deprecated
    public static void setHeadless(boolean headless) {
        App.headless = headless;
    }

    /**
     * Properties to set before the app is started
     */
    public static void setEnvironment() {
        if(!headless) {
            switch(SystemUtilities.getOs()) {
                case WINDOWS, MAC -> {}
                default -> LinuxUtilities.setJavaScaleFactor();
            }
        }
    }
}
