package rs.monetra.personal;

import java.io.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import java.util.Locale;

/** Strict signed wire format shared by the Android installer and JVM tests. */
final class Release {
    static final String ID="rs.monetra.personal";
    static final String CERT="c7c662803f112b04117b7b73dc22984b037607ee49a22223b9baaceb55a530de";
    static final String ROOT="https://github.com/MarkoM123/Monetra/releases/";
    static final String FEED=ROOT+"latest/download/monetra.signed";
    final int code,minimum,size;
    final long expires;
    final boolean mandatory;
    final String version,url,digest,notes;
    static void require(boolean ok){if(!ok)throw new SecurityException("Rejected release");}
    static int number(String n){
        require(n.matches("[1-9][0-9]{0,8}"));
        return Integer.parseInt(n);
    }
    Release(byte[] envelope,byte[] publicKey,int installed,int highest,long now)throws Exception{
        require(envelope.length<=8192);
        String[] parts=new String(envelope,StandardCharsets.US_ASCII).split("[.]",-1);
        require(parts.length==2);
        byte[] payload=Base64.getDecoder().decode(parts[0]);
        Signature signature=Signature.getInstance("SHA256withECDSA");
        signature.initVerify(KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(publicKey)));
        signature.update(payload);
        require(signature.verify(Base64.getDecoder().decode(parts[1])));
        String[] f=new String(payload,StandardCharsets.UTF_8).split("\n",-1);
        require(f.length==12&&f[0].equals("monetra-v1")&&ID.equals(f[1]));
        version=f[2];code=number(f[3]);minimum=number(f[4]);
        require(version.matches("[0-9]{1,6}[.][0-9]{1,6}[.][0-9]{1,6}")&&code>installed&&code>=highest&&minimum<=code);
        require(f[5].matches("[0-9]{10}")&&f[6].matches("[0-9]{10}"));
        long issued=Long.parseLong(f[5]);expires=Long.parseLong(f[6]);
        require(issued<=now&&now<expires&&expires-issued<=31L*86400);
        require(f[7].equals("true")||f[7].equals("false"));
        mandatory=Boolean.parseBoolean(f[7])||installed<minimum;
        size=number(f[8]);digest=f[9];url=f[10];notes=f[11];
        require(size<=100000000&&digest.matches("[a-f0-9]{64}"));
        require(url.equals(ROOT+"download/v"+version+"/Monetra.apk"));
        require(notes.matches("[^\\p{Cc}\\p{Cf}]{1,512}"));
    }
    static void redirect(URI u){
        require("https".equals(u.getScheme())&&"release-assets.githubusercontent.com".equals(u.getRawAuthority())
            &&u.getRawPath().startsWith("/github-production-release-asset/")&&u.getFragment()==null);
    }
    static String hex(byte[] bytes){
        StringBuilder b=new StringBuilder();
        for(byte x:bytes)b.append(String.format(Locale.ROOT,"%02x",x&255));
        return b.toString();
    }
    void identity(String name,long actual,String label,String cert){
        require(ID.equals(name)&&actual==code&&version.equals(label)&&CERT.equals(cert));
    }
    void transfer(InputStream in,OutputStream out,long free)throws Exception{
        if(free<2L*size+1048576)throw new IOException("Storage");
        MessageDigest hash=MessageDigest.getInstance("SHA-256");
        byte[] buf=new byte[32768];int n,total=0;
        while((n=in.read(buf))!=-1){
            total+=n;require(total<=size);
            hash.update(buf,0,n);out.write(buf,0,n);
        }
        require(total==size&&digest.equals(hex(hash.digest())));
    }
}
