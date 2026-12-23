package rs.monetra.personal;
import java.io.*;
import java.nio.file.*;
import java.net.URI;
import java.util.Base64;
import java.security.*;
import java.nio.charset.StandardCharsets;
public class ReleaseTest {
    interface Action {void run()throws Exception;}
    static int count;
    static void reject(Action test)throws Exception{
        try{test.run();}catch(SecurityException|IllegalArgumentException|GeneralSecurityException|IOException expected){count++;return;}
        throw new AssertionError("Expected rejection");
    }
    static void feed(Release r,String s,long space)throws Exception{
        r.transfer(new ByteArrayInputStream(s.getBytes("UTF-8")),new ByteArrayOutputStream(),space);
    }
    public static void main(String[] args)throws Exception{
        byte[] m=Files.readAllBytes(Paths.get(args[0])),key=Files.readAllBytes(Paths.get(args[1]));
        long now=System.currentTimeMillis()/1000;
        Release r=new Release(m,key,110,0,now);
        r.identity(Release.ID,112,"1.2.0",Release.CERT);
        feed(r,"sample",Long.MAX_VALUE);
        reject(()->feed(r,"Sample",Long.MAX_VALUE));
        reject(()->feed(r,"sam",Long.MAX_VALUE));
        reject(()->feed(r,"sample!",Long.MAX_VALUE));
        reject(()->feed(r,"sample",0));
        reject(()->r.identity("other",112,r.version,Release.CERT));
        reject(()->r.identity(Release.ID,112,r.version,"other"));
        reject(()->r.identity(Release.ID,113,r.version,Release.CERT));
        reject(()->r.identity(Release.ID,112,"1.2.1",Release.CERT));
        reject(()->new Release(m,key,112,0,now));
        reject(()->new Release(m,key,110,113,now));
        reject(()->new Release(m,key,110,0,r.expires));
        reject(()->new Release(new byte[0],key,0,0,now));
        reject(()->Release.redirect(new URI("https://example.com/file.apk")));
        reject(()->Release.redirect(new URI("http://release-assets.githubusercontent.com/github-production-release-asset/file")));
        reject(()->Release.number("0"));
        byte[] altered=m.clone();altered[0]='A';
        reject(()->new Release(altered,key,0,0,now));
        String[] parts=new String(m,StandardCharsets.US_ASCII).split("[.]");
        byte[] sig=Base64.getDecoder().decode(parts[1]);sig[sig.length-1]^=1;
        reject(()->new Release((parts[0]+"."+Base64.getEncoder().encodeToString(sig)).getBytes("UTF-8"),key,0,0,now));
        System.out.println("Signed fixture verified, negative checks: "+count);
    }
}
