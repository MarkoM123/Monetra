// Run interactively with JDK 17+ and an authenticated GitHub CLI.
import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import static java.nio.charset.StandardCharsets.UTF_8;

class SetupLite {
    static final String REPO = "MarkoM123/Monetra", BRANCH = "monetra-lite";
    static final String PIN = "MONETRA_LITE_CERT_SHA256", KEY = "MONETRA_LITE_KEYSTORE_BASE64",
                        PASS = "MONETRA_LITE_STORE_PASSWORD";

    static String gh(byte[] input, String... args) throws Exception {
        var command = new ArrayList<>(List.of("gh"));
        command.addAll(List.of(args));
        if (!args[0].equals("api")) command.addAll(List.of("--repo", REPO));
        var builder = new ProcessBuilder(command).redirectError(ProcessBuilder.Redirect.INHERIT);
        builder.environment().put("GH_PROMPT_DISABLED", "1");
        var process = builder.start();
        try (var out = process.getOutputStream()) {
            if (input != null) out.write(input);
        }
        String result = new String(process.getInputStream().readAllBytes(), UTF_8);
        if (process.waitFor() != 0) throw new IOException("GitHub CLI: " + args[0] + " " + args[1]);
        return result.stripTrailing();
    }

    static void restart() throws Exception {
        String head = gh(null, "api", "repos/"+REPO+"/branches/"+BRANCH, "--jq", ".commit.sha");
        String runs = gh(null, "run", "list", "--branch", BRANCH, "--event", "push",
            "--json", "databaseId,workflowName,headSha,conclusion",
            "--jq", ".[] | [.databaseId,.workflowName,.headSha,.conclusion] | @tsv");
        for (String line : runs.lines().toList()) {
            var fields = line.split("\t", -1);
            if (fields.length < 3 || !fields[1].equals("Monetra Lite phone test") || !fields[2].equals(head)) continue;
            System.out.println("https://github.com/"+REPO+"/actions/runs/"+fields[0]);
            if (fields.length == 4 && fields[3].equals("failure")) {
                gh(null, "run", "rerun", fields[0]);
                System.out.println("Build je ponovo pokrenut.");
            } else System.out.println("Proveri status. Ako build koji je u toku ne uspe, ponovi setup.");
            return;
        }
        System.out.println("Nema odgovarajuceg builda na grani monetra-lite.");
    }

    static void setup() throws Exception {
        Console console = System.console();
        if (console == null) throw new IOException("Pokreni iz PowerShell terminala.");
        var names = gh(null,"secret","list","--json","name","--jq",".[].name").lines().toList();
        String pin = null;
        for (String line : gh(null,"variable","list","--json","name,value","--jq",
                ".[] | [.name,.value] | @tsv").lines().toList()) {
            if (line.equals(PIN) || line.startsWith(PIN+"\t")) pin = line.substring(PIN.length()).trim();
        }
        Path file = Path.of(System.getProperty("user.home"),".monetra-lite","lite.p12");
        boolean fresh = Files.notExists(file);
        if ((fresh && pin != null) || ((names.contains(KEY) || names.contains(PASS)) && (fresh || pin == null)))
            throw new IOException("Postoji konfiguracija. Proveri originalni lite.p12 i otisak sertifikata.");
        if (fresh) Files.createDirectories(file.getParent());
        char[] password = console.readPassword("Lozinka za Lite kljuc (16+ ASCII znakova): ");
        if (password == null || !new String(password).matches("[!-~][ -~]{14,}[!-~]"))
            throw new IOException("Koristi bar 16 ASCII znakova bez razmaka na pocetku i kraju.");
        if (fresh) {
            if (!Arrays.equals(password, console.readPassword("Ponovi lozinku: ")))
                throw new IOException("Lozinke se ne poklapaju.");
            String tool = File.separatorChar == '\\' ? "keytool.exe" : "keytool";
            var command = new ProcessBuilder(Path.of(System.getProperty("java.home"),"bin",tool).toString(),
                "-genkeypair","-alias","monetra","-keyalg","RSA","-keysize","3072","-validity","15000",
                "-dname","CN=Monetra Lite Stable","-storetype","PKCS12","-keystore",file.toString(),
                "-storepass:env","LITE_LOCAL_PASSWORD","-keypass:env","LITE_LOCAL_PASSWORD");
            command.environment().put("LITE_LOCAL_PASSWORD",new String(password));
            if (command.inheritIO().start().waitFor()!=0) throw new IOException("Kreiranje kljuca nije uspelo.");
        }
        var store = KeyStore.getInstance("PKCS12");
        try (var in = Files.newInputStream(file)) { store.load(in,password); }
        if (!(store.getKey("monetra",password) instanceof PrivateKey))
            throw new IOException("Nedostaje privatni kljuc monetra.");
        String digest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
            .digest(store.getCertificate("monetra").getEncoded()));
        if (pin != null && !pin.equals(digest)) throw new IOException("Sertifikat se ne poklapa. GitHub nije izmenjen.");
        System.out.println("Sacuvaj rezervnu kopiju: "+file+" i lozinku odvojeno.");
        if (pin == null) gh(null,"variable","set",PIN,"--body",digest);
        if (!names.contains(PASS)) gh(new String(password).getBytes(UTF_8),"secret","set",PASS);
        if (!names.contains(KEY)) gh(Base64.getEncoder().encode(Files.readAllBytes(file)),"secret","set",KEY);
        Arrays.fill(password,'\0');
        System.out.println("Lite potpis je podesen.");
        restart();
    }

    public static void main(String[] args) {
        try { setup(); }
        catch (Exception e) { System.err.println("Greska: "+e.getMessage()); System.exit(1); }
    }
}
