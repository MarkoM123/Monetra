package rs.monetra.personal;
import android.security.keystore.*;
import android.webkit.JavascriptInterface;
import android.util.Base64;
import java.security.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import java.nio.charset.StandardCharsets;

public final class Vault {
    private static final String ALIAS="monetra-ledger-1";
    private static synchronized Key key(boolean create)throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if(ks.containsAlias(ALIAS))return ks.getKey(ALIAS,null);
        if(!create)throw new InvalidKeyException();
        KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setKeySize(256)
            .setBlockModes("GCM").setEncryptionPaddings("NoPadding")
            .setRandomizedEncryptionRequired(true).build());
        return gen.generateKey();
    }
    private static byte[] context(String label){
        if(label==null||!label.matches("ledger|before-restore|v1|before-vault|screen|projection|household"))
            throw new IllegalArgumentException();
        return (ALIAS+"/"+label).getBytes(StandardCharsets.UTF_8);
    }
    @JavascriptInterface public String seal(String label,String value){
        try{
            byte[] aad=context(label);
            if(value==null||value.length()>50000000)return null;
            Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE,key(true));
            c.updateAAD(aad);
            byte[] iv=c.getIV();
            if(iv.length!=12)return null;
            return "1."+Base64.encodeToString(iv,2)+"."+Base64.encodeToString(c.doFinal(value.getBytes(StandardCharsets.UTF_8)),2);
        }catch(Exception e){return null;}
    }
    @JavascriptInterface public String open(String label,String value){
        try{
            if(value==null||value.length()>270000000||!value.startsWith("1.")||value.charAt(18)!='.')return null;
            byte[] iv=Base64.decode(value.substring(2,18),2);
            if(iv.length!=12)return null;
            Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,iv));
            c.updateAAD(context(label));
            return new String(c.doFinal(Base64.decode(value.substring(19),2)),StandardCharsets.UTF_8);
        }catch(Exception e){return null;}
    }
}
